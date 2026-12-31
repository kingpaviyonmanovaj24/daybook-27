/**
 * How the diary is laid out in Google Drive.
 *
 * Drive cannot refuse a write that would undo somebody else's, so no two devices ever write to the same file. Each has
 * its own: `tasks.2027-03.<device>.json` holds the tasks of March as that device last changed them. The diary is what
 * all of these say together. Each record carries the versions it contains (`v`), which tells a later version from a rival.
 */
import { withDefaults } from '../data/store';
import { schemas, type Row, type TableName } from '../data/schema';
import type { Settings } from '../data/types';
import { STORES } from '../data/indexeddb';
import type { Versions } from '../data/adapter';

export const APP = 'daybook-2027';
export const FORMAT = 1;
type AnyRow = Row<TableName>;
type Loose = Record<string, unknown>;

export interface Leaf {
  app: string;
  format: number;
  /** The Google account it belongs to. */
  owner: string;
  device: string;
  table: TableName;
  part: string;
  savedAt: string;
  rows: { row: AnyRow; v: Versions }[];
  removed: { id: string; at: string }[];
}
/** This file was written by a Daybook that knows more than this one. */
export class TooNew extends Error {}

/** Tables that grow every day get a file for each month, so that a change stays a small request in December too. */
const WHOLE = new Set<TableName>(['user_settings', 'reminders', 'goals', 'goal_milestones', 'habits', 'vision_board_items', 'placement_topics', 'projects', 'interview_questions', 'monthly_plans', 'monthly_reviews', 'achievements']);
/** By the day a record was made, which never changes, so a record never moves to another file. */
export const partOf = (table: TableName, row: { createdAt: string } | null) => (WHOLE.has(table) || !row ? 'all' : row.createdAt.slice(0, 7));
export const leafName = (table: TableName, part: string, device: string) => `${table}.${part}.${device}.json`;
const LEAF = /^([a-z_]+)\.(all|\d{4}-\d{2})\.([a-z0-9]+)\.json$/;
export function readName(name: string): { table: TableName; part: string; device: string } | null {
  const m = LEAF.exec(name);
  return m && (STORES as readonly string[]).includes(m[1]!) ? { table: m[1] as TableName, part: m[2]!, device: m[3]! } : null;
}
export const photoName = (id: string) => `photo.${id}`;
/** Left behind by "Erase everything", so that the other devices empty their copy too. */
export const ERASED = 'erased.json';

/** The journal lock, the browser's permission and the last backup file belong to one device and never leave it. */
export const ONE_DEVICE = ['journalLock', 'browserNotifications', 'lastBackup'] as const;
export const outgoing = (table: TableName, row: AnyRow): AnyRow => (table === 'user_settings' ? (Object.fromEntries(Object.entries(row).filter(([k]) => !(ONE_DEVICE as readonly string[]).includes(k))) as unknown as AnyRow) : row);
/** Puts this device's own settings back beside those that came from the account. */
export function incoming(table: TableName, row: AnyRow, local: AnyRow | undefined): AnyRow {
  if (table !== 'user_settings') return row;
  const mine = (local ?? withDefaults(undefined)) as unknown as Loose;
  return { ...withDefaults(row as unknown as Settings), ...Object.fromEntries(ONE_DEVICE.map((k) => [k, mine[k]])) } as unknown as AnyRow;
}

const iso = (v: unknown): v is string => typeof v === 'string' && !Number.isNaN(Date.parse(v));
/** Reads a file and checks its shape. What a record itself says is checked by `sound`. */
export function parseLeaf(text: string, owner: string): Leaf | null {
  let x: Partial<Leaf>;
  try {
    x = JSON.parse(text) as Partial<Leaf>;
  } catch {
    return null;
  }
  if (x?.app !== APP || x.owner !== owner || typeof x.device !== 'string' || !Array.isArray(x.rows) || !Array.isArray(x.removed)) return null;
  if (typeof x.format !== 'number' || x.format > FORMAT) throw new TooNew('Another device uses a newer Daybook. Reload this page to get it too.');
  return {
    ...(x as Leaf),
    rows: x.rows.filter((r) => r && typeof r.row === 'object' && r.row && typeof r.row.id === 'string' && iso(r.row.updatedAt) && iso(r.row.createdAt)).map((r) => ({ row: r.row, v: { ...Object.fromEntries(Object.entries(r.v ?? {}).filter(([, at]) => iso(at))), [x.device!]: r.row.updatedAt } })),
    removed: x.removed.filter((r) => r && typeof r.id === 'string' && iso(r.at)),
  };
}
/** Whether a record makes sense to this app. One that does not is left alone in the account and not shown. */
export const sound = (table: TableName, row: AnyRow): AnyRow | null => {
  const read = schemas[table].safeParse(row);
  return read.success ? (read.data as AnyRow) : null;
};
