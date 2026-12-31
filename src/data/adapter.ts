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
  /** What the version before this change already contained. */
  v: Versions;
  /** The record was deleted, at this moment. */
  gone: string | null;
  /** Grows with each further change, so that one made during sending is not taken for sent. */
  rev: number;
}
/**
 * For each device, the moment of its latest version that is contained in this one, itself included.
 * A version that contains another replaces it; two that do not contain each other were made apart and are merged.
 */
export type Versions = Record<string, string>;
export interface News {
  rows: { table: TableName; row: Row<TableName>; /** The device that wrote it. */ by: string; v: Versions }[];
  /** `all`: the whole diary was erased on purpose, so nothing written before that moment is kept. */
  removed: { table: TableName; id: string; at: string; all?: boolean }[];
}
export type Merge = (table: TableName, base: Row<TableName> | null, mine: Row<TableName>, theirs: Row<TableName>) => { row: Row<TableName>; copy: Row<TableName> | null };
/**
 * What syncing needs from the place the diary is kept. The browser's database stays the diary that is read and written;
 * these methods keep a list of what the account still has to hear, in the same transaction as the change itself.
 */
export interface Ledger {
  /** The account this diary is connected to, or null. */
  account(): string | null;
  /** What this browser is called in the account. A made-up word, nothing about the device. */
  device(): string;
  /** From now on changes are listed. Everything already here is listed too. */
  connect(account: string): Promise<void>;
  pending(): Promise<Pending[]>;
  count(): Promise<number>;
  /** Takes confirmed changes off the list, unless they have changed again since. */
  confirm(sent: { entry: Pending; row: Row<TableName> | null }[]): Promise<void>;
  /** Brings news from other devices into the diary, merging where both sides changed, and says what changed here. */
  receive(news: News, merge: Merge): Promise<Write[]>;
  read<T>(key: string): Promise<T | undefined>;
  keep(key: string, value: unknown): Promise<void>;
  /** Forgets everything known about the account's copy, and lists the whole diary to be sent. */
  startOver(): Promise<void>;
  /** Where a photo is asked for when this device does not have it. */
  whenMissing(find: ((id: string) => Promise<Blob | undefined>) | null): void;
  /** Closes the database, so that it can be removed. */
  close(): void;
}
export type LocalAdapter = DataAdapter & { ledger: Ledger };
