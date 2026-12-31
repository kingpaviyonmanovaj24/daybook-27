import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
// @ts-expect-error plain JavaScript, as the host runs it
import { POST as handler } from '../../api/auth.js';

const POST = handler as (r: Request) => Promise<Response>;
const HERE = 'https://daybook.example';
let google: { status: number; body: object; sent: URLSearchParams[] };
const call = (what: string, { cookie = '', origin = HERE, body = {} }: { cookie?: string; origin?: string | null; body?: object } = {}) =>
  POST(new Request(`${HERE}/api/auth?do=${what}`, { method: 'POST', body: JSON.stringify(body), headers: { host: 'daybook.example', cookie, ...(origin ? { origin } : {}) } }));
const cookies = (r: Response) => r.headers.getSetCookie().filter((c) => !/Max-Age=0/.test(c)).map((c) => c.split(';')[0]).join('; ');
const idToken = `x.${Buffer.from(JSON.stringify({ aud: 'client', sub: '42', email: 'a@example.com', name: 'Asha', picture: 'https://example.com/me.jpg' })).toString('base64url')}.x`;

beforeEach(() => {
  Object.assign(process.env, { GOOGLE_CLIENT_ID: 'client', GOOGLE_CLIENT_SECRET: 'very-secret', SESSION_SECRET: 's'.repeat(40) });
  google = { status: 200, sent: [], body: { access_token: 'access', refresh_token: 'refresh-me', expires_in: 3599, id_token: idToken, scope: 'openid https://www.googleapis.com/auth/drive.appdata' } };
  vi.stubGlobal('fetch', async (_: string, init: RequestInit) => (google.sent.push(init.body as URLSearchParams), new Response(JSON.stringify(google.body), { status: google.status })));
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => (vi.unstubAllGlobals(), vi.restoreAllMocks()));

async function signIn() {
  const start = await call('start');
  const { url } = (await start.json()) as { url: string };
  const state = new URL(url).searchParams.get('state')!;
  return { url: new URL(url), state, trip: cookies(start), finish: (s = state) => call('finish', { cookie: cookies(start), body: { code: 'c', state: s } }) };
}

describe('signing in with Google', () => {
  it('asks for the smallest permission there is, and keeps the secret to itself', async () => {
    const { url, finish } = await signIn();
    expect(url.origin).toBe('https://accounts.google.com');
    expect(url.searchParams.get('scope')).toBe('openid email profile https://www.googleapis.com/auth/drive.appdata');
    expect(url.searchParams.get('redirect_uri')).toBe(`${HERE}/`);
    const done = await finish();
    const text = await done.text();
    // nothing more than is needed: Google also sends a picture
    expect(JSON.parse(text).account).toEqual({ id: '42', email: 'a@example.com', name: 'Asha' });
    for (const c of done.headers.getSetCookie()) expect(c).toMatch(/HttpOnly; SameSite=Lax; Max-Age=\d+; Secure/);
    expect(url.href + text + done.headers.getSetCookie().join()).not.toMatch(/very-secret|refresh-me/);
  });
  it('gives a fresh token to a signed-in browser, and none to any other', async () => {
    const session = cookies(await (await signIn()).finish());
    expect(await (await call('token', { cookie: session })).json()).toMatchObject({ token: 'access', account: { id: '42' } });
    expect(google.sent.at(-1)!.get('refresh_token')).toBe('refresh-me');
    expect((await call('token')).status).toBe(401);
    expect((await call('token', { cookie: session.slice(0, -4) + 'AAAA' })).status).toBe(401);
  });
  it('signs out when access was withdrawn at Google', async () => {
    const session = cookies(await (await signIn()).finish());
    google = { ...google, status: 400, body: { error: 'invalid_grant' } };
    const r = await call('token', { cookie: session });
    expect([r.status, r.headers.getSetCookie()[0]]).toEqual([401, expect.stringContaining('Max-Age=0')]);
    // trouble at Google is no reason to be signed out
    google = { ...google, status: 500, body: {} };
    expect((await call('token', { cookie: session })).status).toBe(502);
  });
  it('refuses strangers, forged returns and a missing permission', async () => {
    expect((await call('token', { origin: 'https://evil.example' })).status).toBe(403);
    expect((await call('start', { origin: null })).status).toBe(403);
    expect((await (await signIn()).finish('forged')).status).toBe(400);
    google.body = { ...google.body, scope: 'openid' };
    expect(await (await (await signIn()).finish()).json()).toEqual({ error: 'no-drive' });
  });
  it('says so when it has not been set up', async () => {
    delete process.env.GOOGLE_CLIENT_SECRET;
    expect((await call('start')).status).toBe(501);
  });
});
