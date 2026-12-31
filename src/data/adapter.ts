import type { Row, TableName } from './types';

export type Snapshot = { [T in TableName]?: Row<T>[] };
export type Write = { table: TableName; put?: Row<TableName>[]; remove?: string[] };

/**
 * The only door between the app and wherever the diary is kept.
 * The browser database implements it today; a Supabase client can implement the same six
 * methods against supabase/schema.sql without any screen changing. See docs/ARCHITECTURE.md.
 */
export interface DataAdapter {
  /** Everything except photo bytes. */
  load(): Promise<Snapshot>;
  /** All writes succeed together or none do. */
  commit(writes: Write[]): Promise<void>;
  putFile(id: string, file: Blob): Promise<void>;
  getFile(id: string): Promise<Blob | undefined>;
  removeFiles(ids: string[]): Promise<void>;
  /** Swap the whole diary for another, atomically. Used when restoring a backup. */
  replaceAll(snapshot: Snapshot, files: Map<string, Blob>): Promise<void>;
}
