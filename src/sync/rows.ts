/** How a record looks on its way to the account and back. Column names are the field names in snake case. */
import type { Row, TableName } from '../data/types';

type Loose = Record<string, unknown>;
const snake = (s: string) => s.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
const camel = (s: string) => s.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());

/** The journal lock, the browser's permission and the last backup file belong to one device and never leave it. */
export const ONE_DEVICE = ['journalLock', 'browserNotifications', 'lastBackup'] as const;
const stays = (table: TableName, field: string) => table === 'user_settings' && (ONE_DEVICE as readonly string[]).includes(field);

export const up = (table: TableName, row: object): Loose => Object.fromEntries(Object.entries(row).filter(([k]) => !stays(table, k)).map(([k, v]) => [snake(k), v]));
export function down<T extends TableName>(row: Loose): Row<T> {
  const out: Loose = {};
  for (const [k, v] of Object.entries(row)) if (k !== 'user_id' && k !== 'synced_at') out[camel(k)] = v;
  for (const k of ['createdAt', 'updatedAt']) out[k] = new Date(out[k] as string).toISOString();
  return out as unknown as Row<T>;
}
/** Puts this device's own settings back beside those that came from the account. */
export function withDevice<T extends TableName>(table: T, remote: Row<T>, local: Row<T> | undefined, blank: Loose): Row<T> {
  if (table !== 'user_settings') return remote;
  const mine = (local ?? blank) as Loose;
  return { ...remote, ...Object.fromEntries(ONE_DEVICE.map((k) => [k, mine[k]])) } as Row<T>;
}
