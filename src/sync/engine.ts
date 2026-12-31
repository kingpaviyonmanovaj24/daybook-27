/**
 * Keeps this device and the diary in Google Drive in step. The diary on screen is always read from and written to the
 * browser's own database; this fetches what other devices changed, merges it, and then sends what Drive does not have.
 *
 * Drive cannot call us when something changes, so it is asked: every few seconds while Daybook is in front, and at once
 * when it comes to the front or the connection returns. Only files whose checksum changed are fetched.
 *
 * Every step can be repeated safely. A device writes only to its own files (see files.ts), and a change leaves the list
 * only once Drive has confirmed, by checksum, that it holds it.
 */
import type { Ledger, News, Pending, Versions } from '../data/adapter';
import { STORES } from '../data/indexeddb';
import { data, discardFiles, ledger, onStir, readFile, settled, takeIn, upToDate, write } from '../data/store';
import type { Row, TableName } from '../data/types';
import { isLeader } from '../lib/leader';
import { same } from '../lib/same';
import { sweepMedia } from '../logic/actions';
import { OtherPerson, Stuck, type Drive, type DriveFile } from './drive';
import { APP, ERASED, FORMAT, incoming, leafName, outgoing, parseLeaf, partOf, photoName, readName, sound, TooNew, type Leaf } from './files';
import { merge } from './merge';
import { NotSetUp, SignedOut } from './session';
import { useSync } from './state';

type AnyRow = Row<TableName>;
type Listed = DriveFile & { /** What it says has been taken in. */ read: boolean };
/** What this device's own file in Drive holds, kept here so that it can be added to without fetching it. */
interface Own {
  rows: Record<string, { row: AnyRow; v: Versions }>;
  removed: Record<string, string>;
}
const keyOf = (table: string, id: string) => `${table}:${id}`;

/** A pause after the last change, so that typing becomes one request rather than fifty. */
const SOON = 1500;
/** Someone who never pauses is saved this often all the same. */
const LONGEST = 12_000;
const EVERY = 20_000;
const EVERY_BEHIND = 180_000;
/** All files are listed again this often. In between, only the changed ones are asked for. */
const ALL_AGAIN = 600_000;
/** Looks this far back, for files that were still being written during the last visit. */
const OVERLAP = 120_000;
const BATCH = 40;
/** Raise this when records gain fields, so that files read by an older Daybook are read once more. */
const READER = 1;

async function each<T>(list: T[], at: number, job: (x: T) => Promise<void>) {
  const left = list.slice();
  await Promise.all(Array.from({ length: Math.min(at, list.length) }, async () => {
    for (let x = left.shift(); x !== undefined; x = left.shift()) await job(x);
  }));
}
const asFile = (x: unknown) => new Blob([JSON.stringify(x)], { type: 'application/json' });

export class Engine {
  private timer = 0;
  private due = 0;
  private busy: Promise<void> | null = null;
  private again = false;
  private failures = 0;
  private stopped = false;
  /** Only the person can help, so there is no point in asking again and again. */
  private halted = false;
  private swept = false;
  private listedAt = 0;
  private lastLook = 0;
  private undo: (() => void)[] = [];
  private drive: Drive;
  private owner: string;
  private files = new Map<string, Listed>();
  private names = new Map<string, Listed>();
  private own = new Map<string, Own>();
  private tombs: Record<string, string> = {};
  /** This device's files that still hold something another device deleted. They are written again at once. */
  private stale = new Set<string>();
  private loaded = false;
  constructor(drive: Drive, owner: string) {
    this.drive = drive;
    this.owner = owner;
  }

  start() {
    ledger()!.whenMissing((id) => this.fetchPhoto(id));
    const wake = () => {
      if (document.visibilityState === 'visible') {
        this.halted = false;
        this.soon(0);
        // leaving: what was just written goes now, since a phone may not come back to it
      } else if (this.due) this.soon(0);
    };
    const off = () => isLeader() && useSync.setState({ status: 'offline' });
    const poll = setInterval(() => !this.halted && !this.failures && navigator.onLine && Date.now() - this.lastLook >= (document.visibilityState === 'visible' ? EVERY : EVERY_BEHIND) - 500 && this.soon(0), 5000);
    addEventListener('online', wake);
    addEventListener('offline', off);
    addEventListener('focus', wake);
    document.addEventListener('visibilitychange', wake);
    this.undo = [onStir(() => this.changed()), () => clearInterval(poll), () => removeEventListener('online', wake), () => removeEventListener('offline', off), () => removeEventListener('focus', wake), () => document.removeEventListener('visibilitychange', wake), () => ledger()?.whenMissing(null)];
    this.soon(0);
  }
  async stop() {
    this.stopped = true;
    clearTimeout(this.timer);
    for (const fn of this.undo) fn();
    await this.busy?.catch(() => undefined);
  }

  private changed() {
    if (!this.due) this.due = Date.now() + LONGEST;
    this.soon(Math.max(0, Math.min(SOON, this.due - Date.now())));
    if (isLeader()) void ledger()?.count().then((waiting) => useSync.setState((s) => ({ waiting, status: s.status === 'synced' && waiting ? 'saving' : s.status })));
  }
  /** Runs shortly, or right after the round that is under way. */
  soon(wait: number) {
    if (this.stopped || this.halted) return;
    if (this.busy) return void (this.again = true);
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => void this.now(), wait);
  }
  /** `asked`: someone pressed the button, so everything is looked at and the work is shown. */
  now(asked = false): Promise<void> {
    if (this.stopped || !isLeader()) return Promise.resolve();
    if (asked) {
      this.halted = false;
      this.failures = 0;
      this.listedAt = 0;
      useSync.setState({ status: navigator.onLine ? 'syncing' : 'offline' });
    }
    return (this.busy ??= this.round().finally(() => {
      this.busy = null;
      if (this.again) {
        this.again = false;
        this.soon(SOON);
      }
    }));
  }

  private async round() {
    const book = ledger();
    if (!book?.account()) return;
    clearTimeout(this.timer);
    this.due = 0;
    this.lastLook = Date.now();
    if (!navigator.onLine) return useSync.setState({ status: 'offline', waiting: await book.count(), heard: true });
    try {
      await settled();
      await this.open(book);
      await this.fetchNews(book);
      useSync.setState({ heard: true, error: null, signedOut: false });
      await this.send(book);
      await this.check(book);
      this.failures = 0;
      const at = Date.now();
      const waiting = await book.count();
      useSync.setState({ status: waiting ? 'saving' : 'synced', waiting, at, cloud: this.size() });
      void book.keep('at', at);
      if (waiting) this.again = true;
      if (!this.swept) {
        // only once everything is here, or a photo whose page has not arrived yet would look unused
        this.swept = true;
        void sweepMedia(7 * 86_400_000);
      }
    } catch (e) {
      if (this.stopped) return;
      this.failures++;
      const signedOut = e instanceof SignedOut;
      this.halted = signedOut || e instanceof OtherPerson || e instanceof NotSetUp || e instanceof TooNew;
      // what went wrong, never what was written
      if (navigator.onLine) console.warn('Daybook could not sync:', e instanceof Error ? e.message : 'unknown reason');
      useSync.setState({ status: navigator.onLine ? 'failed' : 'offline', waiting: await book.count(), error: e instanceof Error ? e.message : 'Google Drive could not be reached.', signedOut, heard: true });
      // tries again by itself, less and less often
      if (!this.halted) this.timer = window.setTimeout(() => void this.now(), e instanceof Stuck ? 300_000 : Math.min(300_000, 5000 * 2 ** Math.min(6, this.failures - 1)) + Math.random() * 2000);
    }
  }

  /* ---- what is known about the folder ------------------------------------ */

  private async open(book: Ledger) {
    if (this.loaded) return;
    const reader = await book.read<number>('reader');
    for (const f of (await book.read<Listed[]>('files')) ?? []) this.note({ ...f, read: f.read && reader === READER });
    this.tombs = (await book.read<Record<string, string>>('tombs')) ?? {};
    await book.keep('reader', READER);
    this.loaded = true;
  }
  private note(f: Listed) {
    this.files.set(f.id, f);
    this.names.set(f.name, f);
  }
  private remember = (book: Ledger) => Promise.all([book.keep('files', [...this.files.values()]), book.keep('tombs', this.tombs)]);
  private async mine(book: Ledger, name: string): Promise<Own> {
    let own = this.own.get(name);
    if (!own) this.own.set(name, (own = (await book.read<Own>(`own:${name}`)) ?? { rows: {}, removed: {} }));
    return own;
  }
  private size() {
    const all = [...this.files.values()];
    const photos = all.filter((f) => f.name.startsWith('photo.'));
    const sum = (list: Listed[]) => list.reduce((n, f) => n + f.size, 0);
    return { bytes: sum(all), files: all.length, photos: photos.length, photoBytes: sum(photos) };
  }

  /* ---- from Google Drive ------------------------------------------------- */

  private async look(book: Ledger) {
    const whole = Date.now() - this.listedAt > ALL_AGAIN;
    const newest = whole ? '' : [...this.files.values()].reduce((m, f) => (f.modified > m ? f.modified : m), '');
    const found = await this.drive.list(newest ? new Date(Date.parse(newest) - OVERLAP).toISOString() : undefined);
    if (whole) {
      const there = new Set(found.map((f) => f.id));
      for (const f of this.files.values())
        if (!there.has(f.id)) {
          this.files.delete(f.id);
          this.names.delete(f.name);
        }
      this.listedAt = Date.now();
    }
    let changed = whole;
    for (const f of found) {
      const known = this.files.get(f.id);
      if (known?.sum !== f.sum || known.modified !== f.modified) {
        this.note({ ...f, read: !!known?.read && known.sum === f.sum });
        changed = true;
      }
    }
    if (changed) await this.remember(book);
  }

  private async fetchNews(book: Ledger) {
    await this.look(book);
    if (await this.wasErased(book)) return;
    const news = [...this.files.values()].filter((f) => !f.read && readName(f.name));
    if (!news.length) return;
    useSync.setState({ status: 'syncing' });
    // the settings come last, so that a new device opens the diary only once the rest of it is there
    news.sort((a, b) => +a.name.startsWith('user_settings') - +b.name.startsWith('user_settings') || (a.name < b.name ? -1 : 1));
    for (let i = 0; i < news.length && !this.stopped; i += BATCH) await this.readSome(book, news.slice(i, i + BATCH));
  }
  private async readSome(book: Ledger, files: Listed[]) {
    const leaves: Leaf[] = [];
    await each(files, 6, async (f) => {
      const text = await (await this.drive.read(f.id))?.text();
      const leaf = text === undefined ? null : parseLeaf(text, this.owner);
      const name = readName(f.name)!;
      if (leaf && leaf.table === name.table && leaf.device === name.device) leaves.push(leaf);
      else if (text !== undefined) console.warn('A file in Google Drive could not be read and was left as it is:', f.name);
    });
    for (const leaf of leaves) for (const { id, at } of leaf.removed) if (!(this.tombs[keyOf(leaf.table, id)]! >= at)) this.tombs[keyOf(leaf.table, id)] = at;
    const news: News = { rows: [], removed: leaves.flatMap((l) => l.removed.map((r) => ({ table: l.table, ...r }))) };
    for (const l of leaves)
      for (const { row, v } of l.rows) {
        if (this.tombs[keyOf(l.table, row.id)]! >= row.updatedAt) continue;
        const good = sound(l.table, upToDate(l.table, incoming(l.table, row, data()[l.table][row.id] as AnyRow | undefined)));
        if (good) news.rows.push({ table: l.table, row: good, by: l.device, v });
      }
    const changes = await takeIn(news, merge);
    const photos = changes.filter((w) => w.table === 'journal_media').flatMap((w) => w.remove ?? []);
    if (photos.length) await discardFiles(photos);
    // what another device has since built upon, or deleted, need not stay in this one's files
    const touched = new Set<string>();
    const me = book.device();
    for (const l of leaves) {
      const name = leafName(l.table, l.part, me);
      const own = await this.mine(book, name);
      if (l.device === me) {
        // sent just before this tab was closed, and not noted down any more
        for (const r of l.rows) if (!own.rows[r.row.id] || own.rows[r.row.id]!.row.updatedAt < r.row.updatedAt) own.rows[r.row.id] = r;
        for (const r of l.removed) own.removed[r.id] ??= r.at;
        touched.add(name);
        continue;
      }
      for (const { row, v } of l.rows)
        if (own.rows[row.id] && (v[me] ?? '') >= own.rows[row.id]!.row.updatedAt) {
          delete own.rows[row.id];
          touched.add(name);
        }
      for (const { id, at } of l.removed)
        if (own.rows[id] && own.rows[id]!.row.updatedAt <= at) {
          delete own.rows[id];
          touched.add(name);
          this.stale.add(name);
        }
    }
    for (const name of touched) await book.keep(`own:${name}`, this.own.get(name));
    for (const f of files) f.read = true;
    await this.remember(book);
  }

  /** Another device emptied the diary on purpose. What was written here since then stays. */
  private async wasErased(book: Ledger): Promise<boolean> {
    const known = await book.read<string>('erased');
    const mark = this.names.get(ERASED);
    if (!mark || mark.read) {
      if (known === undefined) await book.keep('erased', '');
      return false;
    }
    const said = JSON.parse((await (await this.drive.read(mark.id))?.text()) ?? '{}') as { owner?: string; at?: string };
    const at = said.owner === this.owner && said.at ? new Date(said.at).toISOString() : '';
    mark.read = true;
    await this.remember(book);
    if (known === undefined || !at || at <= known) {
      // a diary that joins later was never part of what was erased
      await book.keep('erased', at || known || '');
      return false;
    }
    const removed = STORES.flatMap((table) => (Object.values(data()[table]) as AnyRow[]).filter((r) => r.updatedAt <= at).map((r) => ({ table, id: r.id, at, all: true })));
    const photos = removed.filter((r) => r.table === 'journal_media').map((r) => r.id);
    await takeIn({ rows: [], removed }, merge);
    await discardFiles(photos);
    await book.startOver();
    await book.keep('erased', at);
    location.reload();
    this.stopped = true;
    return true;
  }

  private async fetchPhoto(id: string): Promise<Blob | undefined> {
    const row = data().journal_media[id];
    if (!row || !navigator.onLine) return undefined;
    const name = photoName(id);
    // a tab that does not do the syncing has no list of its own
    if (!this.names.has(name)) for (const f of (await ledger()?.read<Listed[]>('files')) ?? []) if (f.name === name) this.names.set(name, f);
    const file = this.names.get(name);
    const bytes = file && (await this.drive.read(file.id));
    return bytes ? new Blob([bytes], { type: row.type }) : undefined;
  }

  /* ---- to Google Drive --------------------------------------------------- */

  private async send(book: Ledger) {
    const list = await book.pending();
    if ((!list.length && !this.stale.size) || this.stopped) return;
    useSync.setState({ status: 'saving', waiting: list.length });
    // photos first, so that no device hears of one it cannot fetch. One that fails does not hold up the writing
    let trouble: unknown = null;
    const unsent = new Set<string>();
    await each(list.filter((p) => p.table === 'journal_media' && !p.gone && data().journal_media[p.id]), 2, async (p) => {
      try {
        await this.sendPhoto(book, p.id);
      } catch (e) {
        trouble ??= e;
        unsent.add(p.key);
      }
    });
    if (trouble instanceof SignedOut || trouble instanceof OtherPerson) throw trouble;

    const leaves = new Map<string, { table: TableName; part: string; rows: { entry: Pending; row: AnyRow }[]; gone: Pending[] }>();
    for (const entry of list) {
      if (unsent.has(entry.key)) continue;
      const row = data()[entry.table][entry.id] as AnyRow | undefined;
      if (!entry.gone && !row) {
        // vanished before it was ever sent
        await book.confirm([{ entry, row: null }]);
        continue;
      }
      if (row && !entry.gone && this.tombs[entry.key]! >= row.updatedAt) {
        // brought back after its deletion was sent: it needs a later moment than that
        write([{ table: entry.table, put: [{ ...row, updatedAt: new Date(Date.parse(this.tombs[entry.key]!) + 1).toISOString() } as AnyRow] }]);
        this.again = true;
        continue;
      }
      const part = partOf(entry.table, entry.gone ? entry.base : row!);
      const name = leafName(entry.table, part, book.device());
      if (!leaves.has(name)) leaves.set(name, { table: entry.table, part, rows: [], gone: [] });
      const leaf = leaves.get(name)!;
      if (entry.gone) leaf.gone.push(entry);
      else leaf.rows.push({ entry, row: row! });
    }
    for (const name of this.stale) if (!leaves.has(name)) leaves.set(name, { ...readName(name)!, rows: [], gone: [] });
    // the photos' own records before the pages that show them
    const order = [...leaves].sort(([, a], [, b]) => +(b.table === 'journal_media') - +(a.table === 'journal_media'));
    await each(order, 3, async ([name, leaf]) => {
      if (this.stopped) return;
      await this.sendLeaf(book, name, leaf);
      useSync.setState({ waiting: await book.count() });
    });
    if (trouble) throw trouble;
  }
  private async sendLeaf(book: Ledger, name: string, { table, part, rows, gone }: { table: TableName; part: string; rows: { entry: Pending; row: AnyRow }[]; gone: Pending[] }) {
    const me = book.device();
    const before = await this.mine(book, name);
    const own: Own = { rows: { ...before.rows }, removed: { ...before.removed } };
    for (const { entry, row } of rows) {
      own.rows[row.id] = { row: outgoing(table, row), v: { ...entry.v, [me]: row.updatedAt } };
      delete own.removed[row.id];
    }
    for (const p of gone) {
      delete own.rows[p.id];
      own.removed[p.id] = p.gone!;
    }
    const leaf: Leaf = { app: APP, format: FORMAT, owner: this.owner, device: me, table, part, savedAt: new Date().toISOString(), rows: Object.values(own.rows), removed: Object.entries(own.removed).map(([id, at]) => ({ id, at })) };
    const saved = await this.drive.save(name, asFile(leaf), this.names.get(name)?.id ?? null);
    const old = this.names.get(name);
    if (old && old.id !== saved.id) this.files.delete(old.id);
    this.note({ ...saved, read: true });
    this.own.set(name, own);
    this.stale.delete(name);
    for (const p of gone) this.tombs[p.key] = p.gone!;
    await book.keep(`own:${name}`, own);
    await this.remember(book);
    await book.confirm([...rows, ...gone.map((entry) => ({ entry, row: null }))]);
    if (table === 'journal_media')
      for (const p of gone) {
        const photo = this.names.get(photoName(p.id));
        if (!photo) continue;
        await this.drive.remove(photo.id);
        this.files.delete(photo.id);
        this.names.delete(photo.name);
      }
  }
  private async sendPhoto(book: Ledger, id: string) {
    const name = photoName(id);
    // photos never change, so one that is there need not be sent twice
    if (this.names.has(name)) return;
    const file = await readFile(id);
    if (!file) return;
    this.note({ ...(await this.drive.save(name, file, null)), read: true });
    await this.remember(book);
  }

  /* ---- the first move ---------------------------------------------------- */

  /** After the first time everything was sent: reads it all back and compares it with what is here. */
  private async check(book: Ledger) {
    if ((await book.read('verified')) || (await book.count())) return;
    useSync.setState({ status: 'syncing' });
    let records = 0;
    let wrong = 0;
    const me = book.device();
    await each([...this.names.values()].filter((f) => readName(f.name)?.device === me), 6, async (f) => {
      const leaf = parseLeaf((await (await this.drive.read(f.id))?.text()) ?? '', this.owner);
      const there = new Map(leaf?.rows.map((r) => [r.row.id, r.row]));
      const { table } = readName(f.name)!;
      for (const [id, { row }] of Object.entries((await this.mine(book, f.name)).rows)) {
        const here = data()[table][id] as AnyRow | undefined;
        const back = there.get(id);
        const fine = !!back && same(back, row) && (!here || here.updatedAt !== back.updatedAt || same(outgoing(table, here), back));
        if (fine) records++;
        else wrong++;
      }
    });
    for (const m of Object.values(data().journal_media)) if (!this.names.has(photoName(m.id)) && (await readFile(m.id))) wrong++;
    if (wrong) {
      await book.startOver();
      this.files.clear();
      this.names.clear();
      this.own.clear();
      this.listedAt = 0;
      throw new Error(`${wrong} ${wrong === 1 ? 'record' : 'records'} could not be read back from Google Drive. Everything is still here, and is being sent again.`);
    }
    const verified = { at: new Date().toISOString(), records };
    await book.keep('verified', verified);
    useSync.setState({ verified });
  }

  /** Empties Daybook's folder. The mark tells the other devices to empty their copy as well. */
  async eraseAll(): Promise<string> {
    const at = new Date().toISOString();
    const files = await this.drive.list();
    const mark = await this.drive.save(ERASED, asFile({ app: APP, owner: this.owner, at }), files.find((f) => f.name === ERASED)?.id ?? null);
    await each(files.filter((f) => f.id !== mark.id), 4, (f) => this.drive.remove(f.id));
    return at;
  }
}
