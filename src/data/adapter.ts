import type { Row, TableName } from './types';

export type Snapshot = { [T in TableName]?: Row<T>[] };
export type Write = { table: TableName; put?: Row<TableName>[]; remove?: string[] };

/**
 * The only door between the app and wherever the diary is kept.
 * The browser's database implements it. An account never takes its place: it follows it, through the `Ledger` below.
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

/** A change made on this device that the account has not confirmed yet. */
export interface Pending {
  /** `table:id` */
  key: string;
  table: TableName;
  id: string;
  /** The record as the account last had it, or null when it never did. */
  base: Row<TableName> | null;
  /** The record was deleted, at this moment. */
  gone: string | null;
  /** Grows with each further change, so that one made during sending is not taken for sent. */
  rev: number;
}
export interface News {
  rows: { table: TableName; row: Row<TableName> }[];
  removed: { table: TableName; id: string; at: string }[];
}
/**
 * What syncing needs from the place the diary is kept. The browser's database stays the diary that is read and written;
 * these methods keep a list of what the account still has to hear, in the same transaction as the change itself.
 */
export interface Ledger {
  /** The account this diary is connected to, or null. */
  account(): string | null;
  /** From now on changes are listed. Everything already here is listed too. */
  connect(account: string): Promise<void>;
  disconnect(): Promise<void>;
  pending(): Promise<Pending[]>;
  count(): Promise<number>;
  /** Takes confirmed changes off the list, unless they have changed again since. */
  confirm(sent: { entry: Pending; row: Row<TableName> | null }[]): Promise<void>;
  /** Brings news from the account into the diary, merging where both sides changed, and says what changed here. */
  receive(news: News, merge: (table: TableName, base: Row<TableName> | null, mine: Row<TableName>, theirs: Row<TableName>) => { row: Row<TableName>; copy: Row<TableName> | null }): Promise<Write[]>;
  read<T>(key: string): Promise<T | undefined>;
  keep(key: string, value: unknown): Promise<void>;
  /** Where a photo is asked for when this device does not have it. */
  whenMissing(find: ((id: string) => Promise<Blob | undefined>) | null): void;
}
export type LocalAdapter = DataAdapter & { ledger: Ledger };
