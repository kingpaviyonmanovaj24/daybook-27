/**
 * Sign in with Google, and stay signed in.
 *
 * This small function is the only server part of Daybook. It holds the client secret, which must never reach a browser,
 * and swaps a sign-in for short-lived access tokens. It stores nothing: the long-lived token is encrypted and handed
 * back to the browser in a cookie that scripts cannot read. No diary data ever passes through here.
 *
 * On Vercel it runs as /api/auth. On your own computer vite.config.ts runs this same file.
 * It needs GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET and SESSION_SECRET. See docs/GOOGLE-DRIVE.md.
 */
import { createCipheriv, createDecipheriv, createHash, hkdfSync, randomBytes } from 'node:crypto';

export const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
const SCOPES = `openid email profile ${DRIVE_SCOPE}`;
const HALF_A_YEAR = 180 * 24 * 3600;

/** Tests on this computer may point at a stand-in for Google. Anything but a local address is ignored. */
function google() {
  const test = process.env.DAYBOOK_TEST_GOOGLE ?? '';
  const local = /^http:\/\/127\.0\.0\.1:\d+$/.test(test) ? test : null;
  return { ask: local ? `${local}/o/oauth2/v2/auth` : 'https://accounts.google.com/o/oauth2/v2/auth', token: local ? `${local}/token` : 'https://oauth2.googleapis.com/token' };
}

/* ---- sealed cookies ------------------------------------------------------ */

const keyFor = (use) => Buffer.from(hkdfSync('sha256', process.env.SESSION_SECRET, 'daybook-2027', use, 32));
function seal(use, value) {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', keyFor(use), iv);
  const body = Buffer.concat([c.update(JSON.stringify(value), 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]).toString('base64url');
}
function unseal(use, text) {
  try {
    const all = Buffer.from(text, 'base64url');
    const d = createDecipheriv('aes-256-gcm', keyFor(use), all.subarray(0, 12));
    d.setAuthTag(all.subarray(12, 28));
    return JSON.parse(Buffer.concat([d.update(all.subarray(28)), d.final()]).toString('utf8'));
  } catch {
    return null;
  }
}
function cookieOf(request, name) {
  for (const part of (request.headers.get('cookie') ?? '').split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return v.join('=');
  }
  return null;
}
const cookie = (name, value, age, secure) => `${name}=${value}; Path=/api/auth; HttpOnly; SameSite=Lax; Max-Age=${age}${secure ? '; Secure' : ''}`;
const SESSION = 'daybook_session';
const TRIP = 'daybook_trip';

/* ---- answers ------------------------------------------------------------- */

function answer(status, body, cookies = []) {
  const headers = new Headers({ 'content-type': 'application/json', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
  for (const c of cookies) headers.append('set-cookie', c);
  return new Response(JSON.stringify(body), { status, headers });
}
async function ask(params) {
  const reply = await fetch(google().token, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: process.env.GOOGLE_CLIENT_ID, client_secret: process.env.GOOGLE_CLIENT_SECRET, ...params }), signal: AbortSignal.timeout(15_000) });
  const body = await reply.json().catch(() => ({}));
  return { ok: reply.ok, status: reply.status, body };
}
/** Came straight from Google over TLS in exchange for the secret, so its signature needs no second check. */
function whoIs(idToken) {
  const p = JSON.parse(Buffer.from(idToken.split('.')[1], 'base64url').toString('utf8'));
  if (p.aud !== process.env.GOOGLE_CLIENT_ID || !p.sub) throw new Error('not for this app');
  return { id: p.sub, email: p.email ?? '', name: p.name ?? '' };
}

export async function POST(request) {
  if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET || (process.env.SESSION_SECRET ?? '').length < 32) return answer(501, { error: 'not-set-up' });
  // only Daybook's own pages may ask. A browser always says where a request like this comes from
  const origin = request.headers.get('origin');
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host');
  if (!origin || new URL(origin).host !== host) return answer(403, { error: 'origin' });
  const secure = origin.startsWith('https:');
  const what = new URL(request.url, origin).searchParams.get('do');
  const redirect = `${origin}/`;
  try {
    if (what === 'start') {
      const state = randomBytes(24).toString('base64url');
      const verifier = randomBytes(48).toString('base64url');
      const url = new URL(google().ask);
      url.search = new URLSearchParams({
        client_id: process.env.GOOGLE_CLIENT_ID, redirect_uri: redirect, response_type: 'code', scope: SCOPES, state,
        code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256',
        // offline and consent: Google only then gives the token that keeps this device signed in
        access_type: 'offline', prompt: 'consent select_account',
      }).toString();
      return answer(200, { url: url.toString() }, [cookie(TRIP, seal('trip', { state, verifier, until: Date.now() + 600_000 }), 600, secure)]);
    }
    if (what === 'finish') {
      const { code, state } = await request.json();
      const trip = unseal('trip', cookieOf(request, TRIP) ?? '');
      const over = cookie(TRIP, '', 0, secure);
      if (!trip || trip.state !== state || trip.until < Date.now() || typeof code !== 'string') return answer(400, { error: 'state' }, [over]);
      const got = await ask({ grant_type: 'authorization_code', code, redirect_uri: redirect, code_verifier: trip.verifier });
      if (!got.ok || !got.body.refresh_token) return answer(400, { error: 'refused' }, [over]);
      // people can untick the Drive box on Google's page
      if (!String(got.body.scope ?? '').split(' ').includes(DRIVE_SCOPE)) return answer(400, { error: 'no-drive' }, [over]);
      const account = whoIs(got.body.id_token);
      return answer(200, { account }, [over, cookie(SESSION, seal('session', { refresh: got.body.refresh_token, account }), HALF_A_YEAR, secure)]);
    }
    if (what === 'token') {
      const session = unseal('session', cookieOf(request, SESSION) ?? '');
      if (!session) return answer(401, { error: 'signed-out' });
      const { id, email, name } = session.account;
      session.account = { id, email, name };
      const got = await ask({ grant_type: 'refresh_token', refresh_token: session.refresh });
      if (got.ok) return answer(200, { token: got.body.access_token, seconds: got.body.expires_in, account: session.account }, [cookie(SESSION, seal('session', session), HALF_A_YEAR, secure)]);
      // access was withdrawn, or the token is too old: only a new sign-in helps
      if (got.body.error === 'invalid_grant') return answer(401, { error: 'signed-out' }, [cookie(SESSION, '', 0, secure)]);
      return answer(502, { error: 'google' });
    }
    if (what === 'leave') return answer(200, { ok: true }, [cookie(SESSION, '', 0, secure), cookie(TRIP, '', 0, secure)]);
    return answer(404, { error: 'unknown' });
  } catch (error) {
    // the reason only, never tokens or content
    console.error('auth', what, error instanceof Error ? error.name : 'error');
    return answer(502, { error: 'google' });
  }
}
