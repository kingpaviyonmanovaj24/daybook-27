/**
 * Keeps this device and the account in step. The diary is always read from and written to the browser's own database;
 * this fetches what other devices changed, merges it, and then sends what the account does not have yet.
 *
 * Every step can be repeated safely: records have fixed names, the account refuses older versions, and a change
 * leaves the list only once the account has confirmed it.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Ledger, News, Pending } from '../data/adapter';
import { defaultSettings } from '../data/defaults';
import { STORES } from '../data/indexeddb';
import { data, ledger, onStir, readFile, settled, takeIn } from '../data/store';
import type { Row, TableName } from '../data/types';
import { isLeader } from '../lib/leader';
import { sweepMedia } from '../logic/actions';
import { merge } from './merge';
import { down, up, withDevice } from './rows';
import { useSync } from './state';

type AnyRow = Row<TableName>;
type Loose = Record<string, unknown>;
/** Records asked for at a time. */
const PAGE = 500;
/** Bytes sent at a time, roughly. Journal pages can be long. */
const LOAD = 900_000;
/** Looks this far behind the last visit, for writes that were still under way during it. */
const OVERLAP = 120_000;
const SOON = 700;
const EVERY = 60_000;
const known = new Set<string>(STORES);

class Refused extends Error {}
function must<T>({ data: got, error }: { data: T; error: { message: string; code?: string } | null }): T {
  if (error) throw new Refused(error.message);
  return got;
}

export class Engine {
  private timer = 0;
  private busy: Promise<void> | null = null;
  private again = false;
  private failures = 0;
  private stopped = false;
  private swept = false;
  private undo: (() => void)[] = [];
  private client: SupabaseClient;
  private user: string;
  constructor(client: SupabaseClient, user: string) {
    this.client = client;
    this.user = user;
  }

  start() {
    const book = ledger()!;
    book.whenMissing(async (id) => (data().journal_media[id] ? ((await this.client.storage.from('photos').download(this.photo(id))).data ?? undefined) : undefined));
    const wake = () => document.visibilityState === 'visible' && this.soon(0);
    const off = () => useSync.setState({ status: 'offline' });
    const poll = setInterval(() => document.visibilityState === 'visible' && navigator.onLine && this.soon(0), EVERY);
    addEventListener('online', wake);
    addEventListener('offline', off);
    document.addEventListener('visibilitychange', wake);
    const channel = this.client
      .channel(`diary:${this.user}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'sync_marks', filter: `user_id=eq.${this.user}` }, () => this.soon(150))
      .subscribe((state) => state === 'SUBSCRIBED' && this.soon(0));
    this.undo = [onStir(() => this.soon(SOON)), () => clearInterval(poll), () => removeEventListener('online', wake), () => removeEventListener('offline', off), () => document.removeEventListener('visibilitychange', wake), () => void this.client.removeChannel(channel), () => book.whenMissing(null)];
    this.soon(0);
  }
  async stop() {
    this.stopped = true;
    clearTimeout(this.timer);
    for (const fn of this.undo) fn();
    await this.busy?.catch(() => undefined);
  }

  /** Runs shortly, or right after the round that is under way. */
  soon(wait: number) {
    if (this.stopped) return;
    if (this.busy) return void (this.again = true);
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => void this.now(), wait);
  }
  now(): Promise<void> {
    if (this.stopped || !isLeader()) return Promise.resolve();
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
    if (!navigator.onLine) return useSync.setState({ status: 'offline', waiting: await book.count(), heard: true });
    useSync.setState({ status: 'syncing', waiting: await book.count() });
    try {
      await settled();
      await this.fetchNews(book);
      useSync.setState({ heard: true });
      await this.send(book);
      this.failures = 0;
      useSync.setState({ status: 'synced', waiting: await book.count(), at: Date.now(), error: null });
      if (!this.swept) {
        // only once everything is here, or a photo whose page has not arrived yet would look unused
        this.swept = true;
        void sweepMedia(7 * 86_400_000);
      }
    } catch (e) {
      if (this.stopped) return;
      this.failures++;
      const lost = !navigator.onLine || (!(e instanceof Refused) && e instanceof TypeError) || /fetch|network/i.test(e instanceof Error ? e.message : '');
      if (!lost) console.error('Syncing stopped', e);
      useSync.setState({ status: lost ? 'offline' : 'failed', waiting: await book.count(), error: e instanceof Error ? e.message : 'The account could not be reached.', heard: true });
      // tries again by itself, less and less often
      this.timer = window.setTimeout(() => void this.now(), Math.min(300_000, 5000 * 2 ** Math.min(6, this.failures - 1)));
    }
  }

  /* ---- from the account -------------------------------------------------- */

  private async fetchNews(book: Ledger) {
    const seen = (await book.read<Record<string, number>>('seen')) ?? {};
    const marks = must(await this.client.from('sync_marks').select('table_name,changed_at')) as { table_name: string; changed_at: string }[];
    // deletions first, so that a record deleted and written again ends up written
    const order = marks.map((m) => ({ table: m.table_name, at: Date.parse(m.changed_at) })).filter((m) => m.at > (seen[m.table] ?? 0)).sort((a, b) => +(b.table === 'removed_records') - +(a.table === 'removed_records'));
    for (const { table, at } of order) {
      if (this.stopped) return;
      const since = new Date(Math.max(0, (seen[table] ?? 0) - OVERLAP)).toISOString();
      if (table === 'removed_records') await this.pages(since, 'removed_records', async (list) => void (await takeIn({ rows: [], removed: list.filter((r) => known.has(r.table_name as string)).map((r) => ({ table: r.table_name as TableName, id: r.id as string, at: new Date(r.removed_at as string).toISOString() })) }, merge)));
      else if (known.has(table)) await this.pages(since, table, async (list) => void (await takeIn(this.asNews(table as TableName, list), merge)));
      seen[table] = at;
      await book.keep('seen', { ...seen });
    }
  }
  private async pages(since: string, table: string, use: (list: Loose[]) => Promise<void>) {
    for (let from = 0; ; from += PAGE) {
      const list = must(await this.client.from(table).select('*').gt('synced_at', since).order('synced_at').order('id').range(from, from + PAGE - 1)) as Loose[];
      if (list.length) await use(list);
      if (list.length < PAGE) return;
    }
  }
  private asNews(table: TableName, list: Loose[]): News {
    const mine = data()[table] as Record<string, AnyRow>;
    return { removed: [], rows: list.map((r) => ({ table, row: withDevice(table, down(r), mine[r.id as string], defaultSettings() as Loose) })) };
  }

  /* ---- to the account ---------------------------------------------------- */

  private async send(book: Ledger) {
    // a second pass picks up what the first one had to merge
    for (let pass = 0; pass < 3; pass++) {
      const list = await book.pending();
      if (!list.length) return;
      useSync.setState({ waiting: list.length });
      const gone = list.filter((p) => p.gone);
      for (let i = 0; i < gone.length; i += PAGE) {
        const part = gone.slice(i, i + PAGE);
        must(await this.client.from('removed_records').upsert(part.map((p) => ({ table_name: p.table, id: p.id, removed_at: p.gone! })), { onConflict: 'user_id,table_name,id' }));
        const photos = part.filter((p) => p.table === 'journal_media').map((p) => this.photo(p.id));
        if (photos.length) must(await this.client.storage.from('photos').remove(photos));
        await book.confirm(part.map((entry) => ({ entry, row: null })));
      }
      let refused = 0;
      for (const table of STORES) {
        const rows = list.filter((p) => p.table === table && !p.gone).map((entry) => ({ entry, row: data()[table][entry.id] as AnyRow | undefined })).filter((x): x is { entry: Pending; row: AnyRow } => !!x.row);
        for (const part of this.loads(rows)) refused += await this.sendRows(book, table, part);
      }
      // records that vanished before they were ever sent
      await book.confirm(list.filter((p) => !p.gone && !data()[p.table][p.id]).map((entry) => ({ entry, row: null })));
      if (!refused) return;
    }
  }
  private *loads<T extends { row: AnyRow }>(rows: T[]): Generator<T[]> {
    let part: T[] = [];
    let size = 0;
    for (const x of rows) {
      const n = JSON.stringify(x.row).length;
      if (part.length && (size + n > LOAD || part.length >= PAGE)) {
        yield part;
        part = [];
        size = 0;
      }
      part.push(x);
      size += n;
    }
    if (part.length) yield part;
  }
  /** Returns how many the account refused because it has something newer. Those are fetched and merged at once. */
  private async sendRows(book: Ledger, table: TableName, part: { entry: Pending; row: AnyRow }[]): Promise<number> {
    if (table === 'journal_media') for (const { row } of part) await this.sendPhoto(book, row.id);
    const taken = new Set((must(await this.client.from(table).upsert(part.map((x) => up(table, x.row)), { onConflict: 'user_id,id' }).select('id')) as { id: string }[]).map((r) => r.id));
    await book.confirm(part.filter((x) => taken.has(x.entry.id)));
    const left = part.filter((x) => !taken.has(x.entry.id)).map((x) => x.entry.id);
    if (!left.length) return 0;
    const theirs = must(await this.client.from(table).select('*').in('id', left)) as Loose[];
    const removed = must(await this.client.from('removed_records').select('*').eq('table_name', table).in('id', left)) as Loose[];
    await takeIn({ ...this.asNews(table, theirs), removed: removed.filter((r) => !theirs.some((t) => t.id === r.id)).map((r) => ({ table, id: r.id as string, at: new Date(r.removed_at as string).toISOString() })) }, merge);
    return left.length;
  }
  private photo = (id: string) => `${this.user}/${id}`;
  private async sendPhoto(book: Ledger, id: string) {
    if (await book.read(`photo:${id}`)) return;
    const file = await readFile(id);
    if (!file) return;
    must(await this.client.storage.from('photos').upload(this.photo(id), file, { contentType: file.type, upsert: true }));
    await book.keep(`photo:${id}`, true);
  }
}
