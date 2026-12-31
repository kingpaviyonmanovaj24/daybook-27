import { openDB, type IDBPDatabase } from 'idb';
import type { DataAdapter, Snapshot, Write } from './adapter';
import type { TableName } from './types';

const FILES = 'files';
/** Kept in step with the schema; adding a table means adding it here and raising VERSION. */
export const STORES: readonly TableName[] = [
  'user_settings', 'tasks', 'task_occurrences', 'reminders', 'reminder_log', 'calendar_events', 'goals', 'goal_milestones',
  'habits', 'habit_logs', 'water_logs', 'sleep_logs', 'exercise_logs', 'mood_logs', 'day_notes', 'journal_entries',
  'journal_media', 'memories', 'vision_board_items', 'focus_sessions', 'stopwatch_sessions', 'placement_topics',
  'placement_problems', 'placement_study_sessions', 'projects', 'interview_questions', 'mock_interviews', 'review_entries',
  'monthly_plans', 'achievements',
];
const VERSION = 1;

export async function indexedDbAdapter(name: string, onBlocked?: () => void): Promise<DataAdapter> {
  const db: IDBPDatabase = await openDB(name, VERSION, {
    upgrade(database) {
      for (const store of STORES) if (!database.objectStoreNames.contains(store)) database.createObjectStore(store, { keyPath: 'id' });
      if (!database.objectStoreNames.contains(FILES)) database.createObjectStore(FILES);
    },
    blocked: () => onBlocked?.(),
    // a newer tab wants to upgrade: let it
    blocking: () => db.close(),
  });

  return {
    async load() {
      const tx = db.transaction(STORES as string[], 'readonly');
      const rows = await Promise.all(STORES.map((s) => tx.objectStore(s).getAll()));
      return Object.fromEntries(STORES.map((s, i) => [s, rows[i]])) as Snapshot;
    },
    async commit(writes: Write[]) {
      if (!writes.length) return;
      const tx = db.transaction([...new Set(writes.map((w) => w.table))], 'readwrite', { durability: 'strict' });
      for (const w of writes) {
        const store = tx.objectStore(w.table);
        for (const row of w.put ?? []) void store.put(row);
        for (const id of w.remove ?? []) void store.delete(id);
      }
      await tx.done;
    },
    async putFile(id, file) {
      await db.put(FILES, file, id);
    },
    async getFile(id) {
      return (await db.get(FILES, id)) as Blob | undefined;
    },
    async removeFiles(ids) {
      const tx = db.transaction(FILES, 'readwrite');
      for (const id of ids) void tx.store.delete(id);
      await tx.done;
    },
    async replaceAll(snapshot, files) {
      const tx = db.transaction([...STORES, FILES], 'readwrite', { durability: 'strict' });
      for (const s of STORES) {
        const store = tx.objectStore(s);
        void store.clear();
        for (const row of snapshot[s] ?? []) void store.put(row);
      }
      const bytes = tx.objectStore(FILES);
      void bytes.clear();
      for (const [id, file] of files) void bytes.put(file, id);
      await tx.done;
    },
  };
}
