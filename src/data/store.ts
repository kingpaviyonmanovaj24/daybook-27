/**
 * The diary in memory. Screens read from here and every change goes through `write`, which updates
 * the screen at once and saves in the same breath. Other open tabs are told what changed.
 */
import { create } from 'zustand';
import { instant } from '../lib/clock';
import { same } from '../lib/same';
import type { DataAdapter, Ledger, Merge, News, Snapshot, Write } from './adapter';
import { STORES } from './indexeddb';
import { defaultSettings, SETTINGS_ID, syllabusTopics } from './defaults';
import type { Row, Settings, TableName } from './types';

export type Tables = { [T in TableName]: Record<string, Row<T>> };
export type Draft<T extends TableName> = Omit<Row<T>, 'id' | 'createdAt' | 'updatedAt'> & { id?: string };

const empty = () => Object.fromEntries(STORES.map((s) => [s, {}])) as Tables;

export const useData = create<Tables>()(() => empty());
export const data = () => useData.getState();

type SaveState = { state: 'idle' | 'saving' | 'saved' | 'failed'; error: string | null; at: number | null };
export const useSaveState = create<SaveState>()(() => ({ state: 'idle', error: null, at: null }));

let adapter: (DataAdapter & { ledger?: Ledger }) | null = null;
let channel: BroadcastChannel | null = null;
/** Writes that have not reached the disk, kept in order so a failure can be retried without loss. */
const pending: Write[] = [];
let flushing: Promise<void> | null = null;

export const newId = (): string => crypto.randomUUID();
const stampNow = () => instant().toISOString();

function applyLocal(writes: Write[]) {
  useData.setState((state) => {
    const next: Partial<Record<TableName, Record<string, unknown>>> = {};
    for (const w of writes) {
      const table = (next[w.table] ??= { ...state[w.table] });
      for (const row of w.put ?? []) table[row.id] = row;
      for (const id of w.remove ?? []) delete table[id];
    }
    return next as Partial<Tables>;
  });
}

async function flush() {
  while (pending.length && adapter) {
    const batch = pending.slice();
    useSaveState.setState({ state: 'saving' });
    try {
      await adapter.commit(batch);
      pending.splice(0, batch.length);
      channel?.postMessage(batch);
      stir();
      useSaveState.setState({ state: 'saved', error: null, at: Date.now() });
    } catch (e) {
      useSaveState.setState({ state: 'failed', error: e instanceof Error ? e.message : 'The browser refused to save.' });
      return;
    }
  }
}
const schedule = () => (flushing ??= flush().finally(() => (flushing = null)));
/** Resolves when everything so far is on disk. */
export const settled = async () => {
  while (flushing) await flushing;
};
export const retrySave = () => schedule();
export const hasUnsaved = () => pending.length > 0;

/** Apply several changes as one: one render, one transaction. */
export function write(writes: Write[]) {
  const real = writes.filter((w) => w.put?.length || w.remove?.length);
  if (!real.length) return;
  // with an account, every change needs a moment later than the last one, or the other devices would not take it
  const dated = ledger()?.account() ? real.map((w) => (w.put ? { ...w, put: w.put.map((r) => later(w.table, r)) } : w)) : real;
  applyLocal(dated);
  pending.push(...dated);
  void schedule();
}

/** Never earlier than now, nor than the version it replaces, even when that came from a device with a fast clock. */
function later(table: TableName, row: Row<TableName>): Row<TableName> {
  const known = data()[table][row.id] as Row<TableName> | undefined;
  const now = stampNow();
  const least = known && known !== row && known.updatedAt >= now ? new Date(Date.parse(known.updatedAt) + 1).toISOString() : now;
  return row.updatedAt >= least ? row : { ...row, updatedAt: least };
}

/* ---- the account --------------------------------------------------------- */

export const ledger = (): Ledger | null => adapter?.ledger ?? null;
const stirred = new Set<() => void>();
const stir = () => stirred.forEach((fn) => fn());
/** Called after each change made on this device, in this tab or another. */
export const onStir = (fn: () => void) => {
  stirred.add(fn);
  return () => void stirred.delete(fn);
};
/** Shows news from the account. Anything someone changed here in the same instant stays and is merged next time. */
export async function takeIn(news: News, merge: Merge): Promise<Write[]> {
  if (!adapter?.ledger) return [];
  await settled();
  const seen = data();
  const changes = await adapter.ledger.receive({ ...news, rows: news.rows.map((r) => ({ ...r, row: upToDate(r.table, r.row) })) }, merge);
  const now = data();
  const quiet = changes
    .map((w) => ({ ...w, put: w.put?.filter((r) => now[w.table][r.id] === seen[w.table][r.id]), remove: w.remove?.filter((id) => now[w.table][id] === seen[w.table][id]) }))
    .filter((w) => w.put?.length || w.remove?.length);
  if (quiet.length) {
    applyLocal(quiet);
    channel?.postMessage(quiet);
  }
  // typed in the very moment the news arrived: joined with it now, so that neither undoes the other
  for (const w of changes)
    for (const row of w.put ?? []) {
      const [was, mine] = [seen[w.table][row.id], now[w.table][row.id]] as (Row<TableName> | undefined)[];
      if (mine && mine !== was) write([{ table: w.table, put: [merge(w.table, was ?? null, mine, row).row] }]);
    }
  return quiet;
}

export function build<T extends TableName>(table: T, draft: Draft<T>): Row<T> {
  const now = stampNow();
  const id = draft.id ?? newId();
  const existing = data()[table][id] as Row<T> | undefined;
  return { ...draft, id, createdAt: existing?.createdAt ?? now, updatedAt: now } as unknown as Row<T>;
}

export function put<T extends TableName>(table: T, draft: Draft<T>): Row<T> {
  const row = build(table, draft);
  write([{ table, put: [row] }]);
  return row;
}

export function patch<T extends TableName>(table: T, id: string, change: Partial<Row<T>>): Row<T> | undefined {
  const row = data()[table][id] as Row<T> | undefined;
  if (!row) return undefined;
  const next = { ...row, ...change, id, updatedAt: stampNow() } as Row<T>;
  write([{ table, put: [next] }]);
  return next;
}

/** Removes rows and hands back a function that puts them exactly as they were. */
export function remove(table: TableName, ids: string | string[]): () => void {
  const list = Array.isArray(ids) ? ids : [ids];
  const rows = list.map((id) => data()[table][id]).filter(Boolean) as Row<TableName>[];
  write([{ table, remove: rows.map((r) => r.id) }]);
  return () => write([{ table, put: rows }]);
}

/** Same as `remove`, across tables, for records that belong together. */
export function removeAll(targets: { table: TableName; ids: string[] }[]): () => void {
  const undo: Write[] = targets.map(({ table, ids }) => ({ table, put: ids.map((id) => data()[table][id]).filter(Boolean) as Row<TableName>[] }));
  write(targets.map(({ table, ids }) => ({ table, remove: ids })));
  return () => write(undo);
}

/* ---- settings --------------------------------------------------------- */

const fallback = { ...defaultSettings(), createdAt: '', updatedAt: '' } as Settings;
export const settings = (): Settings => data().user_settings[SETTINGS_ID] ?? fallback;
export const useSettings = (): Settings => useData((s) => s.user_settings[SETTINGS_ID] ?? fallback);
export const saveSettings = (change: Partial<Settings>) => patch('user_settings', SETTINGS_ID, change);

/* ---- files ------------------------------------------------------------ */

const urls = new Map<string, string>();
export async function saveFile(file: Blob, name: string, size: { width: number; height: number }): Promise<string> {
  if (!adapter) throw new Error('The diary is not open yet.');
  const id = newId();
  await adapter.putFile(id, file);
  put('journal_media', { id, name: name.slice(0, 300), type: file.type, size: file.size, ...size });
  return id;
}
export async function fileUrl(id: string): Promise<string | null> {
  const known = urls.get(id);
  if (known) return known;
  const file = await adapter?.getFile(id);
  if (!file) return null;
  const again = urls.get(id);
  if (again) return again;
  const url = URL.createObjectURL(file);
  urls.set(id, url);
  return url;
}
/** Other tabs with this diary start again, for instance because someone signed out. */
export const closeOthers = () => channel?.postMessage('reload');
export const readFile = (id: string) => adapter?.getFile(id) ?? Promise.resolve(undefined);
export async function discardFiles(ids: string[]) {
  if (!ids.length) return;
  remove('journal_media', ids);
  await adapter?.removeFiles(ids);
  for (const id of ids) {
    const url = urls.get(id);
    if (url) URL.revokeObjectURL(url);
    urls.delete(id);
  }
}

/* ---- opening and replacing the diary ---------------------------------- */

/** What rows saved before a field existed are taken to say. */
const LATER: { [T in TableName]?: Partial<Row<T>> } = {
  tasks: { skippedAt: null, moves: [] },
  task_occurrences: { skippedAt: null },
  placement_topics: { completedOn: null },
  day_notes: { cheered: [] },
};
export const upToDate = <T extends TableName>(table: T, row: Row<T>): Row<T> => (table in LATER ? { ...LATER[table], ...row } : row);

function toTables(snapshot: Snapshot): Tables {
  const tables = empty();
  for (const s of STORES) for (const row of (snapshot[s] ?? []) as Row<TableName>[]) (tables[s] as Record<string, Row<TableName>>)[row.id] = upToDate(s, row);
  return tables;
}

/** Settings gain new fields over time; anything missing takes its default. */
export function withDefaults(saved: Settings | undefined): Settings {
  const base = defaultSettings();
  const now = stampNow();
  if (!saved) return { ...base, createdAt: now, updatedAt: now };
  return {
    ...base,
    ...saved,
    nudges: { ...base.nudges, ...saved.nudges },
    score: { weights: { ...base.score.weights, ...saved.score?.weights }, levels: saved.score?.levels ?? base.score.levels },
    pomodoro: { ...base.pomodoro, ...saved.pomodoro },
    resume: { ...base.resume, ...saved.resume },
  };
}

/** First run lays out the blank diary: default settings and the untouched syllabus. No activity is ever invented. */
function prepare(tables: Tables): Write[] {
  const writes: Write[] = [];
  const saved = tables.user_settings[SETTINGS_ID];
  const next = withDefaults(saved);
  if (!saved || !same(saved, next)) writes.push({ table: 'user_settings', put: [next] });
  if (!saved) {
    const now = stampNow();
    writes.push({ table: 'placement_topics', put: syllabusTopics().filter((t) => !tables.placement_topics[t.id]).map((t) => ({ ...t, createdAt: now, updatedAt: now })) });
  }
  return writes;
}

export async function openDiary(source: DataAdapter & { ledger?: Ledger }, channelName?: string) {
  adapter = source;
  const tables = toTables(await source.load());
  const setup = prepare(tables);
  useData.setState(tables, true);
  if (setup.length) {
    write(setup);
    await settled();
  }
  if (channelName && typeof BroadcastChannel !== 'undefined') {
    channel?.close();
    channel = new BroadcastChannel(channelName);
    channel.onmessage = (e: MessageEvent<Write[] | 'reload'>) => (e.data === 'reload' ? location.reload() : (applyLocal(e.data), stir()));
  }
}

export async function replaceDiary(snapshot: Snapshot, files: Map<string, Blob>) {
  if (!adapter) throw new Error('The diary is not open yet.');
  await settled();
  const tables = toTables(snapshot);
  const setup = prepare(tables);
  // a restored diary is this device's newest word on everything in it
  if (ledger()?.account()) for (const s of STORES) for (const [id, row] of Object.entries(tables[s])) (tables[s] as Record<string, Row<TableName>>)[id] = { ...row, updatedAt: stampNow() };
  for (const w of setup) for (const row of w.put ?? []) (tables[w.table] as Record<string, Row<TableName>>)[row.id] = row;
  await adapter.replaceAll(Object.fromEntries(STORES.map((s) => [s, Object.values(tables[s])])) as Snapshot, files);
  for (const url of urls.values()) URL.revokeObjectURL(url);
  urls.clear();
  pending.length = 0;
  useData.setState(tables, true);
  channel?.postMessage('reload');
  stir();
}

/* ---- reading ---------------------------------------------------------- */

const lists = new WeakMap<object, unknown[]>();
/** The rows of a table as an array that only changes when the table does. */
export function rows<T extends TableName>(table: Record<string, Row<T>>): Row<T>[] {
  let list = lists.get(table) as Row<T>[] | undefined;
  if (!list) lists.set(table, (list = Object.values(table)));
  return list;
}
export const useRows = <T extends TableName>(table: T): Row<T>[] => useData((s) => rows<T>(s[table] as Record<string, Row<T>>));
export const useRow = <T extends TableName>(table: T, id: string | null | undefined): Row<T> | undefined => useData((s) => (id ? (s[table][id] as Row<T> | undefined) : undefined));
