/**
 * What happens when the same record was changed in two places. Pure, so every case can be tested.
 *
 * Changes to different fields are both kept. When one field was changed twice, the later change stands, except that
 * nobody's writing is dropped: longer texts are kept one under the other, and a journal page is kept as two pages.
 */
import type { Row, TableName } from '../data/types';
import { plain, same } from '../lib/same';

type Loose = Record<string, unknown>;
type AnyRow = Row<TableName>;
/** Fields that hold writing rather than a name or a choice. */
const WRITING = new Set(['notes', 'note', 'description', 'text', 'healthNote', 'feedback', 'plan', 'docs', 'problem', 'answer', 'question', 'intention', 'achievements', 'challenges', 'lessons', 'personal', 'dates']);
const APART = '\n\n(Also written on another device)\n';
function bothTexts(newer: string, older: string): string {
  if (!older.trim() || newer.includes(older.trim())) return newer;
  if (!newer.trim() || older.includes(newer.trim())) return older;
  return `${newer}${APART}${older}`.slice(0, 20_000);
}
/** Lists where only belonging matters, not order. */
const SETS = new Set(['wellness', 'cheered', 'keepHabits', 'dropHabits', 'habitIds', 'projectIds', 'tags', 'kept', 'except', 'weakAreas', 'tech']);
const words = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === 'string');
const joined = (lists: string[][]) => [...new Set(lists.flat())];

function field(name: string, base: unknown, mine: unknown, theirs: unknown, mineIsNewer: boolean, writing: boolean): unknown {
  if (same(mine, theirs) || same(mine, base)) return theirs;
  if (same(theirs, base)) return mine;
  const [newer, older] = mineIsNewer ? [mine, theirs] : [theirs, mine];
  // sets of names, such as ticks: what either side added is added, what either side took away is gone
  if (SETS.has(name) && words(base) && words(newer) && words(older)) return joined([newer, older]).filter((x) => !base.includes(x) || (newer.includes(x) && older.includes(x)));
  // three lines, each with its own place
  if (name === 'priorities' && words(base) && words(mine) && words(theirs) && mine.length === theirs.length) return mine.map((x, i) => field('', base[i] ?? '', x, theirs[i], mineIsNewer, false));
  if (plain(mine) && plain(theirs)) {
    const from = plain(base) ? base : {};
    return Object.fromEntries([...new Set([...Object.keys(theirs), ...Object.keys(mine)])].map((k) => [k, field(k, from[k], mine[k], theirs[k], mineIsNewer, writing || name === 'answers')]).filter(([, v]) => v !== undefined));
  }
  if ((writing || WRITING.has(name)) && typeof newer === 'string' && typeof older === 'string') return bothTexts(newer, older);
  return newer;
}

const PAGE = ['html', 'text', 'words'] as const;
export interface Merged {
  row: AnyRow;
  /** A second page, when two versions of one journal page could not become one. */
  copy: AnyRow | null;
}
/** `base` is the record as both sides last knew it. Without one, they were written apart. */
export function merge(table: TableName, base: AnyRow | null, mine: AnyRow, theirs: AnyRow): Merged {
  const a = mine as unknown as Loose;
  const b = theirs as unknown as Loose;
  if (same(a, b)) return { row: theirs, copy: null };
  const mineIsNewer = mine.updatedAt === theirs.updatedAt ? fixed(a) > fixed(b) : mine.updatedAt > theirs.updatedAt;
  if (!base) {
    // a record laid out by a new diary, and never touched, gives way to one that was
    if (untouched(table, mine)) return { row: theirs, copy: null };
    if (untouched(table, theirs)) return { row: mine, copy: null };
    if (table === 'daily_reports' || table === 'monthly_reviews') {
      // written by two devices: the first one stands, and reading it on either counts
      const [first, second] = mine.createdAt <= theirs.createdAt ? [a, b] : [b, a];
      return { row: { ...first, seen: first.seen ?? second.seen, updatedAt: after(mine, theirs) } as unknown as AnyRow, copy: null };
    }
    if (table === 'user_settings') return { row: mineIsNewer ? mine : theirs, copy: null };
  }
  if (!base && (table === 'day_notes' || table === 'review_entries' || table === 'monthly_plans')) {
    const [newer, older] = mineIsNewer ? [a, b] : [b, a];
    // pages with one record a day: what only one side filled in is kept
    const blank = (v: unknown) => v === null || v === undefined || v === '' || v === false || v === 0 || (Array.isArray(v) && !v.some(Boolean)) || (plain(v) && !Object.keys(v).length);
    const row = Object.fromEntries(Object.entries(newer).map(([k, v]) => [k, blank(v) ? (older[k] ?? v) : SETS.has(k) && words(v) && words(older[k]) ? joined([v, older[k]]) : plain(v) && plain(older[k]) ? { ...older[k], ...v } : v]));
    return { row: { ...row, updatedAt: after(mine, theirs) } as unknown as AnyRow, copy: null };
  }
  // everything else, such as a diary carried over by a backup and then written in on both sides: the later choice, and all of the writing
  const o = (base ?? {}) as unknown as Loose;
  const out: Loose = {};
  for (const k of new Set([...Object.keys(b), ...Object.keys(a)])) out[k] = k === 'id' ? b[k] : k === 'createdAt' ? (String(a[k]) < String(b[k]) ? a[k] : b[k]) : k === 'updatedAt' ? '' : field(k, o[k], a[k], b[k], mineIsNewer, false);
  let copy: AnyRow | null = null;
  if (table === 'journal_entries') {
    const mineWrote = !same(a.html, o.html);
    const theyWrote = !same(b.html, o.html);
    const winner = mineWrote && (!theyWrote || mineIsNewer) ? a : b;
    for (const k of PAGE) out[k] = winner[k];
    const loser = winner === a ? b : a;
    if (mineWrote && theyWrote && !same(a.html, b.html) && String(loser.text ?? '').trim()) {
      // the same name on every device, so the second page is only ever made once
      const id = `${String(loser.id).slice(0, 80)}~${Date.parse(String(loser.updatedAt)).toString(36)}`;
      copy = { ...loser, id, title: `${String(loser.title || 'This page')} (another version)`.slice(0, 400) } as unknown as AnyRow;
    }
  }
  const row = { ...out, updatedAt: '' } as unknown as AnyRow;
  const settled = (x: Loose) => same({ ...out, updatedAt: '' }, { ...x, updatedAt: '' });
  const [asMine, asTheirs] = [settled(a), settled(b)];
  // when one of the two already says it all it stands, the later one if both do
  row.updatedAt = asTheirs && !(asMine && mineIsNewer) && mine.updatedAt !== theirs.updatedAt ? theirs.updatedAt : asMine && mineIsNewer && mine.updatedAt !== theirs.updatedAt ? mine.updatedAt : after(mine, theirs);
  return { row, copy };
}
/** For two changes in the same millisecond: any order will do, as long as every device picks the same one. */
const fixed = (row: Loose) => JSON.stringify(row, (_, v: unknown) => (plain(v) ? Object.fromEntries(Object.entries(v).sort(([x], [y]) => (x < y ? -1 : 1))) : v));
/** Later than both, so that the merged record wins everywhere, even if a device's clock is off. */
const after = (a: AnyRow, b: AnyRow) => new Date(Math.max(Date.parse(a.updatedAt), Date.parse(b.updatedAt)) + 1).toISOString();
const untouched = (table: TableName, row: AnyRow) => (table === 'user_settings' ? !(row as Row<'user_settings'>).onboarded : table === 'placement_topics' && row.createdAt === row.updatedAt);
