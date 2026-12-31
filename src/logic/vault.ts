import { mediaIn } from './actions';
import { rows, type Tables } from '../data/store';
import type { Achievement, Memory } from '../data/types';
import type { DateKey } from '../lib/dates';

/** One thing in the vault: kept there by hand, or gathered from where it already lives in the diary. */
export interface Keepsake {
  id: string;
  kind: Memory['kind'];
  title: string;
  text: string;
  date: DateKey;
  photo: string | null;
  /** The place it was gathered from. Empty for things kept by hand, which can be edited here. */
  from: { label: string; to: string } | null;
  memory: Memory | null;
}
export interface Picture {
  id: string;
  caption: string;
  date: DateKey;
  from: { label: string; to: string } | null;
}

const KIND: Partial<Record<Achievement['kind'], Memory['kind']>> = { achievement: 'achievement', skill: 'achievement', book: 'achievement', personal: 'milestone', memorable: 'moment' };
const newest = (a: { date: DateKey; id: string }, b: { date: DateKey; id: string }) => (a.date === b.date ? (a.id < b.id ? 1 : -1) : a.date < b.date ? 1 : -1);

export function keepsakes(t: Tables): Keepsake[] {
  const list: Keepsake[] = [];
  for (const m of rows<'memories'>(t.memories)) list.push({ id: m.id, kind: m.kind, title: m.title, text: m.text, date: m.date, photo: m.mediaId, from: null, memory: m });
  for (const e of rows<'journal_entries'>(t.journal_entries)) {
    const kind = e.type === 'milestone' ? 'milestone' : e.favorite || e.type === 'memory' ? 'memory' : null;
    if (kind) list.push({ id: e.id, kind, title: e.title, text: e.text, date: e.date, photo: e.coverId ?? mediaIn(e.html)[0] ?? null, from: { label: 'Journal', to: `/journal/${e.id}` }, memory: null });
  }
  for (const g of rows<'goals'>(t.goals)) if (g.status === 'completed' && g.completedOn) list.push({ id: g.id, kind: 'achievement', title: g.title, text: g.description, date: g.completedOn, photo: g.coverId, from: { label: 'Goal reached', to: `/goals/${g.id}` }, memory: null });
  for (const a of rows<'achievements'>(t.achievements)) {
    const kind = KIND[a.kind];
    if (kind) list.push({ id: a.id, kind, title: a.title, text: a.note, date: a.date, photo: null, from: { label: 'Yearly review', to: '/review/yearly' }, memory: null });
  }
  for (const n of rows<'day_notes'>(t.day_notes)) if (n.milestone) list.push({ id: n.id, kind: 'milestone', title: n.milestone, text: '', date: n.date, photo: null, from: { label: 'A marked day', to: `/calendar?view=day&date=${n.date}` }, memory: null });
  return list.sort(newest);
}

/** Every photo in the journal and the vault, each once. */
export function pictures(t: Tables): Picture[] {
  const found = new Map<string, Picture>();
  const add = (p: Picture) => !found.has(p.id) && t.journal_media[p.id] && found.set(p.id, p);
  for (const m of rows<'memories'>(t.memories)) if (m.mediaId) add({ id: m.mediaId, caption: m.title || m.text, date: m.date, from: m.entryId ? { label: 'Open the page', to: `/journal/${m.entryId}` } : null });
  for (const e of rows<'journal_entries'>(t.journal_entries)) {
    const from = { label: 'Open the page', to: `/journal/${e.id}` };
    for (const tag of e.html.match(/<img [^>]*data-media[^>]*>/g) ?? []) {
      const id = /data-media="([^"]+)"/.exec(tag)?.[1];
      if (id) add({ id, caption: plain(/alt="([^"]*)"/.exec(tag)?.[1] ?? '') || e.title, date: e.date, from });
    }
    if (e.coverId) add({ id: e.coverId, caption: e.title, date: e.date, from });
  }
  return [...found.values()].sort(newest);
}
/** The few characters the editor writes as entities. */
const plain = (s: string) => s.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
