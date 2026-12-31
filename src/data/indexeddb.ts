import { openDB, type IDBPDatabase, type IDBPTransaction } from 'idb';
import type { Ledger, LocalAdapter, Merge, News, Pending, Snapshot, Versions, Write } from './adapter';
import type { Row, TableName } from './types';
import { same } from '../lib/same';

const FILES = 'files';
/** What the account has not confirmed yet, and where syncing stands. Both empty until someone signs in. */
const OUTBOX = 'outbox';
const SYNC = 'sync';
/** For each record the account knows: who wrote the present version and what it contains. */
const LINEAGE = 'lineage';
interface Line {
  key: string;
  by: string;
  v: Versions;
  /** Where it was written here: what it was before, in case another device changed the same version. */
  base: Any | null;
}
/** Everything either of the two contains. */
function union(a: Versions, b: Versions): Versions {
  const out = { ...a };
  for (const [d, at] of Object.entries(b)) if (!(out[d]! >= at)) out[d] = at;
  return out;
}
const contains = (v: Versions, by: string, at: string) => (v[by] ?? '') >= at;
/** Kept in step with the schema; adding a table means adding it here and raising VERSION. */
export const STORES: readonly TableName[] = [
  'user_settings', 'tasks', 'task_occurrences', 'reminders', 'reminder_log', 'calendar_events', 'goals', 'goal_milestones',
  'habits', 'habit_logs', 'water_logs', 'sleep_logs', 'exercise_logs', 'mood_logs', 'day_notes', 'journal_entries',
  'journal_media', 'memories', 'vision_board_items', 'focus_sessions', 'stopwatch_sessions', 'placement_topics',
  'placement_problems', 'placement_study_sessions', 'projects', 'interview_questions', 'mock_interviews', 'review_entries',
  'monthly_plans', 'daily_reports', 'monthly_reviews', 'achievements',
];
const VERSION = 4;

type Any = Row<TableName>;
const keyOf = (table: TableName, id: string) => `${table}:${id}`;

export async function indexedDbAdapter(name: string, onBlocked?: () => void): Promise<LocalAdapter> {
  const db: IDBPDatabase = await openDB(name, VERSION, {
    upgrade(database) {
      for (const store of STORES) if (!database.objectStoreNames.contains(store)) database.createObjectStore(store, { keyPath: 'id' });
      for (const store of [FILES, SYNC]) if (!database.objectStoreNames.contains(store)) database.createObjectStore(store);
      for (const store of [OUTBOX, LINEAGE]) if (!database.objectStoreNames.contains(store)) database.createObjectStore(store, { keyPath: 'key' });
    },
    blocked: () => onBlocked?.(),
    // a newer tab wants to upgrade: let it
    blocking: () => db.close(),
  });
  let account = ((await db.get(SYNC, 'account')) as string | undefined) ?? null;
  let device = ((await db.get(SYNC, 'device')) as string | undefined) ?? '';
  let missing: ((id: string) => Promise<Blob | undefined>) | null = null;

  /** Notes that a record is about to change, with the version the account knows. */
  const list = async (tx: IDBPTransaction<unknown, string[], 'readwrite'>, table: TableName, id: string, removed: boolean) => {
    const box = tx.objectStore(OUTBOX);
    const known = (await box.get(keyOf(table, id))) as Pending | undefined;
    const here = ((await tx.objectStore(table).get(id)) as Any | undefined) ?? null;
    const base = known ? known.base : here;
    const v = known ? known.v : (((await tx.objectStore(LINEAGE).get(keyOf(table, id))) as Line | undefined)?.v ?? {});
    // a deletion is always later than what it deletes, even if that came from a device with a fast clock
    const gone = removed ? new Date(Math.max(Date.now(), here ? Date.parse(here.updatedAt) + 1 : 0)).toISOString() : null;
    await box.put({ key: keyOf(table, id), table, id, base, v, gone, rev: (known?.rev ?? 0) + 1 } satisfies Pending);
  };

  const ledger: Ledger = {
    account: () => account,
    device: () => device,
    async connect(to) {
      const tx = db.transaction([...STORES, OUTBOX, SYNC], 'readwrite', { durability: 'strict' });
      const box = tx.objectStore(OUTBOX);
      for (const table of STORES)
        for (const id of (await tx.objectStore(table).getAllKeys()) as string[]) if (!(await box.get(keyOf(table, id)))) await box.put({ key: keyOf(table, id), table, id, base: null, v: {}, gone: null, rev: 1 } satisfies Pending);
      const name = device || crypto.randomUUID().replaceAll('-', '').slice(0, 12);
      await tx.objectStore(SYNC).put(to, 'account');
      await tx.objectStore(SYNC).put(name, 'device');
      await tx.done;
      account = to;
      device = name;
    },
    async startOver() {
      const to = account;
      if (!to) return;
      const tx = db.transaction([OUTBOX, SYNC, LINEAGE], 'readwrite', { durability: 'strict' });
      const sync = tx.objectStore(SYNC);
      const stay = await Promise.all(['who', 'erased'].map(async (k) => [k, (await sync.get(k)) as unknown] as const));
      await Promise.all([tx.objectStore(OUTBOX).clear(), sync.clear(), tx.objectStore(LINEAGE).clear()]);
      for (const [k, v] of stay) if (v !== undefined) await sync.put(v, k);
      await tx.done;
      // a new name: whatever this browser wrote before is somebody else's work from here on
      device = '';
      await ledger.connect(to);
    },
    pending: async () => (await db.getAll(OUTBOX)) as Pending[],
    count: () => db.count(OUTBOX),
    async confirm(sent) {
      if (!sent.length) return;
      const tx = db.transaction([OUTBOX, LINEAGE], 'readwrite');
      const box = tx.objectStore(OUTBOX);
      const lines = tx.objectStore(LINEAGE);
      for (const { entry, row } of sent) {
        const now = (await box.get(entry.key)) as Pending | undefined;
        if (!now) continue;
        if (now.rev === entry.rev) await box.delete(entry.key);
        // changed again while it was on its way: what was sent is now what the account knows
        else await box.put({ ...now, base: row, v: row ? { ...entry.v, [device]: row.updatedAt } : now.v });
        if (row) await lines.put({ key: entry.key, by: device, v: { ...entry.v, [device]: row.updatedAt }, base: entry.base } satisfies Line);
        else await lines.delete(entry.key);
      }
      await tx.done;
    },
    async receive(news: News, merge: Merge) {
      const done: Write[] = [];
      const tables = [...new Set([...news.rows.map((r) => r.table), ...news.removed.map((r) => r.table)])];
      if (!tables.length) return done;
      const tx = db.transaction([...tables, OUTBOX, LINEAGE], 'readwrite', { durability: 'strict' }) as unknown as IDBPTransaction<unknown, string[], 'readwrite'>;
      const box = tx.objectStore(OUTBOX);
      const lines = tx.objectStore(LINEAGE);
      for (const { table, id, at, all } of news.removed) {
        const store = tx.objectStore(table);
        const mine = (await store.get(id)) as Any | undefined;
        // an edit made after the deletion is worth more than the deletion
        if (mine && mine.updatedAt > at) continue;
        const waiting = (await box.get(keyOf(table, id))) as Pending | undefined;
        // never sent from here, so whoever deleted it did not know about it: a diary kept before signing in, or a page written offline
        if (mine && waiting && !waiting.gone && !all && (!waiting.base || (table === 'journal_entries' && (waiting.base as Row<'journal_entries'>).html !== (mine as Row<'journal_entries'>).html))) {
          const row = { ...mine, updatedAt: new Date(Date.parse(at) + 1).toISOString() } as Any;
          await store.put(row);
          await box.put({ ...waiting, rev: waiting.rev + 1 });
          done.push({ table, put: [row] });
          continue;
        }
        await box.delete(keyOf(table, id));
        await lines.delete(keyOf(table, id));
        if (!mine) continue;
        await store.delete(id);
        done.push({ table, remove: [id] });
      }
      for (const { table, row: theirs, by, v } of news.rows) {
        const store = tx.objectStore(table);
        const key = keyOf(table, theirs.id);
        const mine = (await store.get(theirs.id)) as Any | undefined;
        const waiting = (await box.get(key)) as Pending | undefined;
        const line = (await lines.get(key)) as Line | undefined;
        // an old copy of something this device has long known
        if (contains((waiting ?? line)?.v ?? {}, by, theirs.updatedAt)) continue;
        const take = async (known: Versions = {}) => {
          await store.put(theirs);
          await lines.put({ key, by, v: union(v, known), base: null } satisfies Line);
          done.push({ table, put: [theirs] });
        };
        /** Keeps what both sides did, and lists it to be sent, as a version that contains both. */
        const join = async (base: Any | null, now: Any, known: Versions, rev: number) => {
          const { row, copy } = merge(table, base, now, theirs);
          if (row.updatedAt === theirs.updatedAt) {
            await box.delete(key);
            await take(waiting ? known : {});
          } else if (row.updatedAt === now.updatedAt && !waiting) return;
          else {
            await store.put(row);
            await box.put({ key, table, id: theirs.id, base: theirs, v: union(v, known), gone: null, rev } satisfies Pending);
            done.push({ table, put: [row] });
          }
          if (copy && !(await store.get(copy.id))) {
            await store.put(copy);
            await box.put({ key: keyOf(table, copy.id), table, id: copy.id, base: null, v: {}, gone: null, rev: 1 } satisfies Pending);
            done.push({ table, put: [copy] });
          }
        };
        if (waiting) {
          if (waiting.gone && theirs.updatedAt <= waiting.gone) await box.put({ ...waiting, base: theirs, v: union(waiting.v, v) });
          else if (waiting.gone || !mine) {
            await box.delete(key);
            await take(waiting.v);
          } else await join(waiting.base, mine, waiting.v, waiting.rev + 1);
        } else if (!mine) await take();
        // two devices merged the same two versions into the same third one
        else if (mine.updatedAt === theirs.updatedAt && same(mine, theirs)) await lines.put({ key, by: line?.by ?? by, base: line?.base ?? null, v: union(line?.v ?? {}, v) } satisfies Line);
        else if (line && contains(v, line.by, mine.updatedAt)) await take();
        // neither knew the other. Whoever wrote one of them brings them together; everyone else waits for that
        else if (line?.by === device) await join(line.base, mine, line.v, 1);
        else if (theirs.updatedAt > mine.updatedAt) await take();
      }
      await tx.done;
      return done;
    },
    read: async <T,>(key: string) => (await db.get(SYNC, key)) as T | undefined,
    keep: async (key, value) => void (await db.put(SYNC, value, key)),
    whenMissing: (find) => void (missing = find),
    close: () => db.close(),
  };

  return {
    ledger,
    async load() {
      const tx = db.transaction(STORES as string[], 'readonly');
      const rows = await Promise.all(STORES.map((s) => tx.objectStore(s).getAll()));
      return Object.fromEntries(STORES.map((s, i) => [s, rows[i]])) as Snapshot;
    },
    async commit(writes: Write[]) {
      if (!writes.length) return;
      const tx = db.transaction([...new Set<string>(writes.map((w) => w.table)), ...(account ? [OUTBOX, LINEAGE] : [])], 'readwrite', { durability: 'strict' }) as unknown as IDBPTransaction<unknown, string[], 'readwrite'>;
      for (const w of writes) {
        const store = tx.objectStore(w.table);
        for (const row of w.put ?? []) {
          if (account) await list(tx, w.table, row.id, false);
          void store.put(row);
        }
        for (const id of w.remove ?? []) {
          if (account) await list(tx, w.table, id, true);
          void store.delete(id);
        }
      }
      await tx.done;
    },
    async putFile(id, file) {
      await db.put(FILES, file, id);
    },
    async getFile(id) {
      const here = (await db.get(FILES, id)) as Blob | undefined;
      if (here || !missing) return here;
      const found = await missing(id).catch(() => undefined);
      if (found) await db.put(FILES, found, id);
      return found;
    },
    async removeFiles(ids) {
      const tx = db.transaction(FILES, 'readwrite');
      for (const id of ids) void tx.store.delete(id);
      await tx.done;
    },
    async replaceAll(snapshot, files) {
      const tx = db.transaction([...STORES, FILES, OUTBOX, LINEAGE], 'readwrite', { durability: 'strict' }) as unknown as IDBPTransaction<unknown, string[], 'readwrite'>;
      for (const s of STORES) {
        const store = tx.objectStore(s);
        const next = snapshot[s] ?? [];
        if (account) {
          const stay = new Set(next.map((r) => r.id));
          for (const id of (await store.getAllKeys()) as string[]) if (!stay.has(id)) await list(tx, s, id, true);
          for (const row of next) await list(tx, s, row.id, false);
        }
        void store.clear();
        for (const row of next) void store.put(row);
      }
      const bytes = tx.objectStore(FILES);
      void bytes.clear();
      for (const [id, file] of files) void bytes.put(file, id);
      await tx.done;
    },
  };
}
