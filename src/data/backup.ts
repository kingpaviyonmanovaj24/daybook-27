/** A backup is a zip file with every record as JSON and every photo as itself. Loaded only when one is made or restored. */
import type { Snapshot } from './adapter';
import { data, readFile, replaceDiary, rows, saveSettings, settings, settled, withDefaults } from './store';
import { schemas, TABLES, type Row, type TableName } from './schema';
import type { Settings } from './types';
import { unzip, zip, type Entry } from '../lib/zip';

const APP = 'daybook-2027';
const FORMAT = 1;
/** Something is wrong with the chosen file. The message is written for the person choosing it. */
export class BackupError extends Error {}

const EXTENSION: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/avif': 'avif', 'image/gif': 'gif', 'image/svg+xml': 'svg' };
const ABOUT = `DAYBOOK 2027, a backup of the whole diary.

To bring it back: open Daybook, go to Settings, then "Storage", and choose "Restore a backup".
diary.json holds every record. The photos folder holds every picture.

This file is not encrypted. Anyone who can open it can read the journal, so keep it somewhere safe.
`;

export async function makeBackup(): Promise<{ file: Blob; name: string }> {
  await settled();
  const now = data();
  const at = new Date();
  const tables = Object.fromEntries(TABLES.map((t) => [t, rows(now[t] as Record<string, Row<TableName>>)])) as Record<string, unknown[]>;
  // the journal's lock belongs to this device, and a copy of it could be guessed at in peace; the mail script's key is nobody else's business
  tables.user_settings = [{ ...settings(), journalLock: null, mail: null, lastBackup: at.toISOString() }];
  const entries: Entry[] = [
    { name: 'README.txt', data: ABOUT },
    { name: 'diary.json', data: JSON.stringify({ app: APP, format: FORMAT, savedAt: at.toISOString(), tables }) },
  ];
  for (const m of rows<'journal_media'>(now.journal_media)) {
    const photo = await readFile(m.id);
    if (photo) entries.push({ name: `photos/${m.id}.${EXTENSION[m.type] ?? 'img'}`, data: photo });
  }
  const two = (n: number) => String(n).padStart(2, '0');
  return { file: await zip(entries, at), name: `daybook-2027-backup-${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())}.zip` };
}
export const noteBackup = () => saveSettings({ lastBackup: new Date().toISOString() });

export interface Found {
  snapshot: Snapshot;
  files: Map<string, Blob>;
  savedAt: string | null;
  /** Records that did not make sense and are left out. */
  unread: number;
  /** Photos the diary mentions but the file does not hold. */
  lost: number;
}

/** Reads a backup and checks every record before anything in the diary is touched. */
export async function readBackup(file: Blob): Promise<Found> {
  const wrong = new BackupError('This is not a Daybook backup. Choose the zip file that was saved from this page.');
  const entries = await unzip(file).catch(() => {
    throw wrong;
  });
  // a backup that was unpacked and zipped again may sit inside a folder
  const main = [...entries.keys()].find((n) => n === 'diary.json' || n.endsWith('/diary.json'));
  if (!main) throw wrong;
  const text = await entries.get(main)!().catch(() => {
    throw new BackupError('This backup is damaged and cannot be read. Nothing was changed.');
  });
  let saved: { app?: unknown; format?: unknown; savedAt?: unknown; tables?: Record<string, unknown> };
  try {
    saved = JSON.parse(new TextDecoder().decode(text));
  } catch {
    throw wrong;
  }
  if (saved?.app !== APP || typeof saved.tables !== 'object' || !saved.tables) throw wrong;
  if (typeof saved.format !== 'number' || saved.format > FORMAT) throw new BackupError('This backup was made by a newer version of Daybook.');

  const snapshot: Snapshot = {};
  let unread = 0;
  for (const table of TABLES) {
    const list = Array.isArray(saved.tables[table]) ? (saved.tables[table] as unknown[]) : [];
    const good: Row<TableName>[] = [];
    for (const row of list) {
      // settings gain fields over time, and an older backup will not have them yet
      const read = schemas[table].safeParse(table === 'user_settings' ? withDefaults(row as Settings) : row);
      if (read.success) good.push(read.data as Row<TableName>);
      else unread++;
    }
    (snapshot as Record<string, Row<TableName>[]>)[table] = good;
  }
  const folder = main.slice(0, -'diary.json'.length);
  const files = new Map<string, Blob>();
  let lost = 0;
  const media = snapshot.journal_media ?? [];
  const photos = new Map([...entries.keys()].filter((n) => n.startsWith(`${folder}photos/`)).map((n) => [n.slice(folder.length + 7).replace(/\.\w+$/, ''), n]));
  snapshot.journal_media = [];
  for (const m of media) {
    const bytes = photos.has(m.id) && m.type.startsWith('image/') ? await entries.get(photos.get(m.id)!)!().catch(() => null) : null;
    if (bytes) {
      files.set(m.id, new Blob([bytes], { type: m.type }));
      snapshot.journal_media.push(m);
    } else lost++;
  }
  return { snapshot, files, savedAt: typeof saved.savedAt === 'string' && !Number.isNaN(Date.parse(saved.savedAt)) ? saved.savedAt : null, unread, lost };
}

export async function restoreBackup(found: Found) {
  const { journalLock, mail } = settings();
  const mine = found.snapshot.user_settings?.map((s) => ({ ...s, journalLock, mail }));
  await replaceDiary({ ...found.snapshot, user_settings: mine }, found.files);
}
/** Back to the first page. Used for "Erase everything". */
export const eraseDiary = () => replaceDiary({}, new Map());

export function download(file: Blob, name: string) {
  const url = URL.createObjectURL(file);
  Object.assign(document.createElement('a'), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
