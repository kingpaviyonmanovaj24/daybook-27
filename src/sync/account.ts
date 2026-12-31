/** Signing in and out, and starting the engine. The client library is only fetched when an account is used. */
import type { AuthChangeEvent, Session, SupabaseClient } from '@supabase/supabase-js';
import { cloud } from './config';
import type { Engine } from './engine';
import { useSync } from './state';
import { ledger, retrySave, settled } from '../data/store';

let client: Promise<SupabaseClient> | null = null;
let engine: Engine | null = null;
let name = 'daybook';
let recover: (() => void) | null = null;
/** Called when someone comes back from a "new password" email. */
export const onRecovery = (fn: () => void) => void (recover = fn);

function open(): Promise<SupabaseClient> {
  if (!cloud) return Promise.reject(new Error('No account service is set up.'));
  return (client ??= import('@supabase/supabase-js').then(({ createClient }) => {
    const c = createClient(cloud!.url, cloud!.key, {
      // the engine tries again by itself, and says so meanwhile
      db: { retry: false },
      global: { fetch: (input, init) => fetch(input, { ...init, signal: init?.signal ?? AbortSignal.timeout(45_000) }) },
      auth: { flowType: 'pkce', storageKey: `${name}-auth`, persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    });
    c.auth.onAuthStateChange((event: AuthChangeEvent, session: Session | null) => {
      if (event === 'PASSWORD_RECOVERY') setTimeout(() => recover?.());
      // the calls that follow must wait until this one has returned
      else if (event === 'SIGNED_OUT' && ledger()?.account()) useSync.setState({ status: 'failed', error: 'You have been signed out. Sign in again to go on syncing.' });
      else if (session && ledger()?.account() === session.user.id && !engine) setTimeout(() => void run(session));
    });
    return c;
  }));
}

async function run(session: Session) {
  if (engine) return;
  useSync.setState({ email: session.user.email ?? null, status: 'syncing' });
  const [{ Engine }, c] = await Promise.all([import('./engine'), open()]);
  if (engine) return;
  engine = new Engine(c, session.user.id);
  engine.start();
}

/** At start-up. Does nothing, and loads nothing, unless this diary is connected to an account or a sign-in link was opened. */
export async function startSync(diary: string) {
  name = diary;
  const connected = ledger()?.account();
  const back = new URLSearchParams(location.search).has('code');
  if (!cloud || (!connected && !back)) return;
  addEventListener('online', () => void (!engine && ledger()?.account() && syncNow().catch(() => undefined)));
  if (connected) {
    useSync.setState({ status: navigator.onLine ? 'syncing' : 'offline', heard: false });
    // offline, or on a slow line, the diary does not wait to go on by itself
    setTimeout(() => useSync.setState({ heard: true }), 10_000);
  }
  try {
    const { data } = await (await open()).auth.getSession();
    if (back) history.replaceState(null, '', location.pathname + location.search.replace(/([?&])code=[^&]*&?/, '$1').replace(/[?&]$/, '') + location.hash);
    if (data.session) await enter(data.session);
    else if (connected) useSync.setState({ status: navigator.onLine ? 'failed' : 'offline', error: 'You have been signed out. Sign in again to go on syncing.', heard: true });
  } catch {
    useSync.setState({ status: connected ? 'offline' : 'off', heard: true });
  }
}

export class OtherAccount extends Error {}
/** Connects this diary to the account that has just signed in, and starts. What is here is added to what is there. */
async function enter(session: Session) {
  const book = ledger()!;
  const now = book.account();
  if (now && now !== session.user.id) {
    await (await open()).auth.signOut({ scope: 'local' });
    throw new OtherAccount('This diary already belongs to another account. Sign out of that one first.');
  }
  if (!now) {
    await settled();
    await book.connect(session.user.id);
  }
  await run(session);
}

export async function signIn(email: string, password: string) {
  const { data, error } = await (await open()).auth.signInWithPassword({ email, password });
  if (error) throw error;
  await enter(data.session);
}
/** Returns false when the address has to be confirmed by email first. */
export async function signUp(email: string, password: string): Promise<boolean> {
  const { data, error } = await (await open()).auth.signUp({ email, password, options: { emailRedirectTo: here() } });
  if (error) throw error;
  if (!data.session) return false;
  await enter(data.session);
  return true;
}
const here = () => location.origin + location.pathname;
export async function askNewPassword(email: string) {
  const { error } = await (await open()).auth.resetPasswordForEmail(email, { redirectTo: here() });
  if (error) throw error;
}
export async function setPassword(password: string) {
  const { error } = await (await open()).auth.updateUser({ password });
  if (error) throw error;
}
/** The diary stays on this device, no longer connected. */
export async function signOut() {
  await engine?.stop();
  engine = null;
  await ledger()?.disconnect();
  await (await open()).auth.signOut({ scope: 'local' }).catch(() => undefined);
  useSync.setState({ status: 'off', email: null, waiting: 0, at: null, error: null, heard: true });
}
export async function syncNow() {
  await retrySave();
  if (engine) return engine.now();
  const { data } = await (await open()).auth.getSession();
  if (data.session) await enter(data.session);
}
