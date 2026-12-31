/** The Google sign-in, as the page sees it. The access token lives in this variable and nowhere else; it is gone when the page is. */
export interface Account {
  id: string;
  email: string;
  name: string;
}
/** Someone has to sign in again: never signed in here, or access was withdrawn. */
export class SignedOut extends Error {}
/** This copy of Daybook has no Google keys yet. */
export class NotSetUp extends Error {}
export class Unreachable extends Error {}

interface Token {
  value: string;
  until: number;
  account: Account;
}
let token: Token | null = null;
let asking: Promise<Token> | null = null;

async function call<T>(what: string, body?: object): Promise<T> {
  let reply: Response;
  try {
    reply = await fetch(`/api/auth?do=${what}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body ?? {}), credentials: 'same-origin', signal: AbortSignal.timeout(25_000) });
  } catch {
    throw new Unreachable('Daybook’s sign-in could not be reached.');
  }
  const got = (await reply.json().catch(() => null)) as (T & { error?: string }) | null;
  if (reply.ok && got) return got;
  if (got?.error === 'signed-out') throw new SignedOut('You have been signed out of Google. Sign in again to go on saving to your Drive.');
  if (got?.error === 'no-drive') throw new Error('Google Drive was not allowed. Sign in again and leave the box about Daybook’s own data ticked.');
  if (got?.error === 'state') throw new Error('The sign-in took too long or was started in another window. Try once more.');
  if (got?.error === 'refused') throw new Error('Google did not accept the sign-in. Try once more.');
  // no function answers here at all, or it has no keys
  if (reply.status === 501 || reply.status === 404 || reply.status === 405) throw new NotSetUp('Google sign-in is not set up for this copy of Daybook.');
  throw new Unreachable('Google could not be reached.');
}

/** A valid access token, fetched again shortly before it runs out. */
export async function accessToken(fresh = false): Promise<Token> {
  if (token && !fresh && token.until > Date.now() + 120_000) return token;
  return (asking ??= call<{ token: string; seconds: number; account: Account }>('token')
    .then((t) => (token = { value: t.token, until: Date.now() + t.seconds * 1000, account: t.account }))
    .finally(() => (asking = null)));
}
export const forgetToken = () => void (token = null);

const BACK = 'daybook:back';
export const JUST = 'daybook:just-signed-in';
export const PROBLEM = 'daybook:sign-in-problem';
/** Leaves for Google's own page. Full pages, not pop-ups, so it works in every phone browser and in the installed app. */
export async function goToGoogle() {
  const { url } = await call<{ url: string }>('start');
  sessionStorage.setItem(BACK, location.search + (location.hash || '#/today'));
  location.assign(url);
}
/** True when this page is only the way back from Google, and is about to be replaced by the one that was left. */
export async function comingBack(): Promise<boolean> {
  const q = new URLSearchParams(location.search);
  const state = q.get('state');
  if (!state || (!q.has('code') && !q.has('error'))) return false;
  const code = q.get('code');
  const to = location.pathname + (sessionStorage.getItem(BACK) ?? '#/settings');
  sessionStorage.removeItem(BACK);
  // the code is worth nothing after this, but it need not stay in the address or the history
  history.replaceState(null, '', location.pathname);
  try {
    if (!code) throw new Error(q.get('error') === 'access_denied' ? 'You closed Google’s page without allowing it. Nothing has changed.' : 'Google did not complete the sign-in.');
    await call('finish', { code, state });
    localStorage.removeItem(LEFT);
    sessionStorage.setItem(JUST, '1');
  } catch (e) {
    sessionStorage.setItem(PROBLEM, e instanceof Error ? e.message : 'The sign-in did not work.');
  }
  history.replaceState(null, '', to);
  location.reload();
  return true;
}
const LEFT = 'daybook-leaving';
/** Without a connection the cookie cannot be taken away yet. That is noted, and done the next time Daybook opens. */
export async function leaveGoogle() {
  forgetToken();
  localStorage.setItem(LEFT, '1');
  await call('leave').then(() => localStorage.removeItem(LEFT), () => undefined);
}
export const finishLeaving = () => (localStorage.getItem(LEFT) ? leaveGoogle() : Promise.resolve());
