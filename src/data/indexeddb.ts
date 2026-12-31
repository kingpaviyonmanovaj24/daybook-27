import { openDB, type IDBPDatabase, type IDBPTransaction } from 'idb';
import type { Ledger, LocalAdapter, Pending, Snapshot, Write } from './adapter';
import type { Row, TableName } from './types';

const FILES = 'files';
/** What the account has not confirmed yet, and where syncing stands. Both empty until someone signs in. */
const OUTBOX = 'outbox';
const SYNC = 'sync';
/** Kept in step with the schema; adding a table means adding it here and raising VERSION. */
export const STORES: readonly TableName[] = [
  'user_settings', 'tasks', 'task_occurrences', 'reminders', 'reminder_log', 'calendar_events', 'goals', 'goal_milestones',
  'habits', 'habit_logs', 'water_logs', 'sleep_logs', 'exercise_logs', 'mood_logs', 'day_notes', 'journal_entries',
  'journal_media', 'memories', 'vision_board_items', 'focus_sessions', 'stopwatch_sessions', 'placement_topics',
  'placement_problems', 'placement_study_sessions', 'projects', 'interview_questions', 'mock_interviews', 'review_entries',
  'monthly_plans', 'daily_reports', 'monthly_reviews', 'achievements',
];
const VERSION = 3;

type Any = Row<TableName>;
const keyOf = (table: TableName, id: string) => `${table}:${id}`;

export async function indexedDbAdapter(name: string, onBlocked?: () => void): Promise<LocalAdapter> {
  const db: IDBPDatabase = await openDB(name, VERSION, {
    upgrade(database) {
      for (const store of STORES) if (!database.objectStoreNames.contains(store)) database.createObjectStore(store, { keyPath: 'id' });
      for (const store of [FILES, SYNC]) if (!database.objectStoreNames.contains(store)) database.createObjectStore(store);
      if (!database.objectStoreNames.contains(OUTBOX)) database.createObjectStore(OUTBOX, { keyPath: 'key' });
    },
    blocked: () => onBlocked?.(),
    // a newer tab wants to upgrade: let it
    blocking: () => db.close(),
  });
  let account = ((await db.get(SYNC, 'account')) as string | undefined) ?? null;
  let missing: ((id: string) => Promise<Blob | undefined>) | null = null;

  /** Notes that a record is about to change, with the version the account knows. */
  const list = async (tx: IDBPTransaction<unknown, string[], 'readwrite'>, table: TableName, id: string, removed: boolean) => {
    const box = tx.objectStore(OUTBOX);
    const known = (await box.get(keyOf(table, id))) as Pending | undefined;
    const here = ((await tx.objectStore(table).get(id)) as Any | undefined) ?? null;
    const base = known ? known.base : here;
    // a deletion is always later than what it deletes, even if that came from a device with a fast clock
    const gone = removed ? new Date(Math.max(Date.now(), here ? Date.parse(here.updatedAt) + 1 : 0)).toISOString() : null;
    await box.put({ key: keyOf(table, id), table, id, base, gone, rev: (known?.rev ?? 0) + 1 } satisfies Pending);
  };

  const ledger: Ledger = {
    account: () => account,
    async connect(to) {
      const tx = db.transaction([...STORES, OUTBOX, SYNC], 'readwrite', { durability: 'strict' });
      const box = tx.objectStore(OUTBOX);
      for (const table of STORES)
        for (const id of (await tx.objectStore(table).getAllKeys()) as string[]) if (!(await box.get(keyOf(table, id)))) await box.put({ key: keyOf(table, id), table, id, base: null, gone: null, rev: 1 } satisfies Pending);
      await tx.objectStore(SYNC).put(to, 'account');
      await tx.done;
      account = to;
    },
    async disconnect() {
      account = null;
      const tx = db.transaction([OUTBOX, SYNC], 'readwrite', { durability: 'strict' });
      await Promise.all([tx.objectStore(OUTBOX).clear(), tx.objectStore(SYNC).clear(), tx.done]);
    },
    pending: async () => (await db.getAll(OUTBOX)) as Pending[],
    count: () => db.count(OUTBOX),
    async confirm(sent) {
      const tx = db.transaction(OUTBOX, 'readwrite');
      for (const { entry, row } of sent) {
        const now = (await tx.store.get(entry.key)) as Pending | undefined;
        if (!now) continue;
        if (now.rev === entry.rev) await tx.store.delete(entry.key);
        // changed again while it was on its way: what was sent is now what the account knows
        else await tx.store.put({ ...now, base: row });
      }
      await tx.done;
    },
    async receive(news, merge) {
      const done: Write[] = [];
      const tables = [...new Set([...news.rows.map((r) => r.table), ...news.removed.map((r) => r.table)])];
      if (!tables.length) return done;
      const tx = db.transaction([...tables, OUTBOX], 'readwrite', { durability: 'strict' }) as unknown as IDBPTransaction<unknown, string[], 'readwrite'>;
      const box = tx.objectStore(OUTBOX);
      for (const { table, id, at } of news.removed) {
        const store = tx.objectStore(table);
        const mine = (await store.get(id)) as Any | undefined;
        // an edit made after the deletion is worth more than the deletion
        if (mine && mine.updatedAt > at) continue;
        await box.delete(keyOf(table, id));
        if (!mine) continue;
        await store.delete(id);
        done.push({ table, remove: [id] });
      }
      for (const { table, row: theirs } of news.rows) {
        const store = tx.objectStore(table);
        const key = keyOf(table, theirs.id);
        const mine = (await store.get(theirs.id)) as Any | undefined;
        const waiting = (await box.get(key)) as Pending | undefined;
        if (waiting?.gone) {
          if (theirs.updatedAt <= waiting.gone) {
            await box.put({ ...waiting, base: theirs });
            continue;
          }
          await box.delete(key);
        } else if (waiting && mine) {
          const { row, copy } = merge(table, waiting.base, mine, theirs);
          if (row.updatedAt === theirs.updatedAt) await box.delete(key);
          else await box.put({ ...waiting, base: theirs, rev: waiting.rev + 1 });
          await store.put(row);
          done.push({ table, put: [row] });
          if (copy && !(await store.get(copy.id))) {
            await store.put(copy);
            await box.put({ key: keyOf(table, copy.id), table, id: copy.id, base: null, gone: null, rev: 1 } satisfies Pending);
            done.push({ table, put: [copy] });
          }
          continue;
        } else if (mine && mine.updatedAt === theirs.updatedAt) continue;
        await store.put(theirs);
        done.push({ table, put: [theirs] });
      }
      await tx.done;
      return done;
    },
    read: async <T,>(key: string) => (await db.get(SYNC, key)) as T | undefined,
    keep: async (key, value) => void (await db.put(SYNC, value, key)),
    whenMissing: (find) => void (missing = find),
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
      const tx = db.transaction([...new Set<string>(writes.map((w) => w.table)), ...(account ? [OUTBOX] : [])], 'readwrite', { durability: 'strict' }) as unknown as IDBPTransaction<unknown, string[], 'readwrite'>;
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
      const tx = db.transaction([...STORES, FILES, OUTBOX], 'readwrite', { durability: 'strict' }) as unknown as IDBPTransaction<unknown, string[], 'readwrite'>;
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
