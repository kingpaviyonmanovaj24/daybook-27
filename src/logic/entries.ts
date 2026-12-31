import { data, put, rows, type Draft } from '../data/store';
import type { DateKey } from '../lib/dates';
import type { JournalEntry } from '../data/types';

const escape = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** Plain writing to paragraphs, one per blank line. */
export const textToHtml = (text: string) => text.trim().split(/\n{2,}/).filter(Boolean).map((p) => `<p>${escape(p).replace(/\n/g, '<br>')}</p>`).join('');
export const countWords = (text: string) => (text.trim() ? text.trim().split(/\s+/).length : 0);

export const blankEntry = (date: DateKey, change: Partial<JournalEntry> = {}): Draft<'journal_entries'> => ({
  date, type: 'daily', title: '', html: '', text: '', words: 0, tags: [], mood: null, location: '', coverId: null, favorite: false, draft: false, ...change,
});
export function writeEntry(date: DateKey, text: string, change: Partial<JournalEntry> = {}): JournalEntry {
  return put('journal_entries', blankEntry(date, { html: textToHtml(text), text: text.trim(), words: countWords(text), ...change }));
}
/** The latest daily entry of a day, if there is one to add to. */
export const dailyEntry = (date: DateKey) =>
  rows<'journal_entries'>(data().journal_entries).filter((e) => e.date === date && e.type === 'daily').sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))[0];
export function addToEntry(entry: JournalEntry, text: string, time: string): JournalEntry {
  const added = `${entry.text ? '\n\n' : ''}${time}\n${text.trim()}`;
  return put('journal_entries', { ...entry, html: `${entry.html}<h3>${escape(time)}</h3>${textToHtml(text)}`, text: entry.text + added, words: entry.words + countWords(text) });
}
/** The first lines of an entry, for lists. */
export const excerpt = (text: string, length = 220) => {
  const flat = text.replace(/\s+/g, ' ').trim();
  if (flat.length <= length) return flat;
  return `${flat.slice(0, flat.lastIndexOf(' ', length) || length)}\u2026`;
};
