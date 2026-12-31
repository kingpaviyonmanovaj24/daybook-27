/** Signing in and out with Google, and starting the engine, which is only fetched when an account is used. */
import type { Engine } from './engine';
import { blankDiary, diaryOf, forget, layOut, openNext, own, takeAside } from './shelf';
import { accessToken, finishLeaving, goToGoogle, JUST, leaveGoogle, type Account } from './session';
import { useSync, type SyncState } from './state';
import { closeOthers, data, ledger, readFile, retrySave, rows, settled, type Tables } from '../data/store';
import { indexedDbAdapter } from '../data/indexeddb';
import type { Row, TableName } from '../data/types';
import { isLeader } from '../lib/leader';

let engine: Engine | null = null;
let name = '';
let tabs: BroadcastChannel | null = null;

/** Only one tab talks to Google. The others show what it says and may ask it to look again. */
function shareState() {
  if (tabs || typeof BroadcastChannel === 'undefined') return;
  tabs = new BroadcastChannel(`${name}-sync`);
  tabs.onmessage = (e: MessageEvent<'look' | 'hello' | Partial<SyncState>>) => {
    if (typeof e.data === 'object') return void (!isLeader() && useSync.setState(e.data));
    if (!isLeader()) return;
    if (e.data === 'look') void engine?.now(true);
    else tabs?.postMessage(useSync.getState());
  };
  useSync.subscribe((s) => isLeader() && tabs?.postMessage(s));
  tabs.postMessage('hello');
}

async function run() {
  const book = ledger();
  const id = book?.account();
  if (!book || !id || engine) return;
  const [who, at, verified] = await Promise.all([book.read<Account>('who'), book.read<number>('at'), book.read<SyncState['verified']>('verified')]);
  useSync.setState({ status: navigator.onLine ? 'syncing' : 'offline', email: who?.email ?? null, name: who?.name ?? null, at: at ?? null, verified: verified ?? null, waiting: await book.count(), heard: false });
  shareState();
  // offline, or on a slow line, the diary does not wait to go on by itself
  setTimeout(() => useSync.setState({ heard: true }), 15_000);
  const [{ Engine }, { Drive }] = await Promise.all([import('./engine'), import('./drive')]);
  if (engine) return;
  engine = new Engine(new Drive(id), id);
  engine.start();
}

/** At start-up. Does nothing, and loads nothing, unless this diary is connected or someone has just come back from Google. */
export async function startSync(diary: string) {
  name = diary;
  const just = sessionStorage.getItem(JUST);
  sessionStorage.removeItem(JUST);
  if (just) {
    try {
      await enter((await accessToken()).account);
    } catch (e) {
      useSync.setState({ error: e instanceof Error ? e.message : 'The sign-in did not work.' });
    }
  }
  if (!ledger()?.account()) await finishLeaving();
  await run();
}

/** A diary laid out by the app that nobody has written in. */
const untouched = (t: Tables) => !Object.values(t.user_settings).some((s) => s.onboarded) && (Object.keys(t) as TableName[]).every((k) => k === 'user_settings' || k === 'placement_topics' || !Object.keys(t[k]).length);

/** Finds the diary that belongs to the account that has just signed in. What was written here before signing in is added to it, never replaced. */
async function enter(account: Account) {
  const book = ledger()!;
  const now = book.account();
  if (now === account.id) return void (await book.keep('who', account));
  const theirs = diaryOf(account.id);
  if (now) return turnTo(theirs ?? blankDiary(), book);
  await settled();
  if (theirs && theirs !== name) {
    // this person's diary is already in this browser. Pages written while signed out come along
    if (!untouched(data())) await bringOver(theirs);
    return turnTo(theirs, book);
  }
  own(name, account.id);
  await book.connect(account.id);
  await book.keep('who', account);
}
/** Opens another diary. The page starts afresh, so that nothing of this one is left in memory. */
async function turnTo(diary: string, book: NonNullable<ReturnType<typeof ledger>>) {
  await settled();
  await book.keep('beside', takeAside());
  openNext(diary);
  layOut({});
  // it signs in again by itself: the diary that opens is either this account's or still nobody's
  sessionStorage.setItem(JUST, '1');
  closeOthers();
  location.reload();
  await new Promise(() => undefined);
}
async function bringOver(to: string) {
  const { merge } = await import('./merge');
  const target = await indexedDbAdapter(to);
  const there = await target.load();
  for (const m of rows<'journal_media'>(data().journal_media)) {
    const file = await readFile(m.id);
    if (file) await target.putFile(m.id, file);
  }
  await target.commit(
    (Object.keys(data()) as TableName[]).flatMap((table) => {
      const known = new Map(((there[table] ?? []) as Row<TableName>[]).map((r) => [r.id, r]));
      const put = (Object.values(data()[table]) as Row<TableName>[]).flatMap((r) => {
        const old = known.get(r.id);
        // settings and the untouched syllabus: the diary that is lived in keeps its own
        if (table === 'user_settings' || (table === 'placement_topics' && r.createdAt === r.updatedAt && old)) return [];
        if (!old) return [r];
        const { row, copy } = merge(table, null, r, old);
        return [...(row.updatedAt === old.updatedAt ? [] : [row]), ...(copy ? [copy] : [])];
      });
      return put.length ? [{ table, put }] : [];
    }),
  );
  target.ledger.close();
  // only now that they are safely in the other one
  const { eraseDiary } = await import('../data/backup');
  await eraseDiary();
}

export const signIn = () => goToGoogle();

/** Closes this account's diary on this device. It stays in Google Drive, and here too unless it is asked to go. */
export async function signOut(removeCopy: boolean) {
  const book = ledger();
  await engine?.stop();
  engine = null;
  await settled();
  await leaveGoogle();
  if (book?.account()) {
    if (removeCopy && !(await book.count())) {
      forget(name);
      layOut({});
      book.close();
      await new Promise<void>((done) => {
        const gone = indexedDB.deleteDatabase(name);
        gone.onsuccess = gone.onerror = () => done();
        // another tab still has it open; it goes when that one reloads
        gone.onblocked = () => done();
      });
    } else {
      await book.keep('beside', takeAside());
      layOut({});
    }
    openNext(blankDiary());
  }
  closeOthers();
  location.hash = '#/today';
  location.reload();
}
/** Puts back what lay beside this diary when it was last closed. Before anything reads it. */
export async function layOutDiary() {
  const things = await ledger()?.read<Record<string, string>>('beside');
  if (!things) return;
  layOut(things);
  await ledger()?.keep('beside', null);
}

export async function syncNow() {
  await retrySave();
  if (!isLeader()) return void tabs?.postMessage('look');
  await engine?.now(true);
}
/** Empties the account as well. Throws, and changes nothing here, when Google cannot be reached. */
export async function eraseAccount(): Promise<(() => Promise<void>) | null> {
  const book = ledger();
  const id = book?.account();
  if (!book || !id) return null;
  const [{ Engine }, { Drive }] = await Promise.all([import('./engine'), import('./drive')]);
  await engine?.stop();
  engine = null;
  let at: string;
  try {
    at = await new Engine(new Drive(id), id).eraseAll();
  } catch (e) {
    void run();
    throw e;
  }
  // to be called once this device's own copy is empty too
  return async () => {
    await book.startOver();
    await book.keep('erased', at);
  };
}
