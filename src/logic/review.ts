import { textToHtml, writeEntry } from './entries';
import { data, put } from '../data/store';
import type { ReviewEntry } from '../data/types';
import { addDays, weekKey, type DateKey, type WeekStart } from '../lib/dates';

export type Span = ReviewEntry['period'];
export interface Question {
  id: string;
  text: string;
  hint: string;
}
export const QUESTIONS: Record<Span, Question[]> = {
  daily: [
    { id: 'accomplished', text: 'What did I accomplish today?', hint: 'Small things count' },
    { id: 'incomplete', text: 'What is still open?', hint: 'And does it still matter?' },
    { id: 'productive', text: 'Was I productive?', hint: 'By your own measure' },
    { id: 'learned', text: 'What did I learn?', hint: 'About a subject, a person or yourself' },
    { id: 'health', text: 'Did I look after my health?', hint: 'Sleep, water, movement, quiet' },
    { id: 'improve', text: 'What can I do better tomorrow?', hint: 'One thing is enough' },
  ],
  weekly: [
    { id: 'achievement', text: 'What was my biggest achievement?', hint: 'The one you would tell a friend' },
    { id: 'challenge', text: 'What was the main challenge?', hint: 'And what helped, if anything did' },
    { id: 'highlights', text: 'What do I want to remember?', hint: 'A moment, a sentence, a person' },
    { id: 'next', text: 'What is next week about?', hint: 'One intention' },
  ],
  monthly: [
    { id: 'achievements', text: 'What were my biggest achievements?', hint: 'The ones that made you smile' },
    { id: 'challenges', text: 'What challenged me?', hint: 'And what helped, if anything did' },
    { id: 'learned', text: 'What did I learn?', hint: 'About a subject, a person or yourself' },
    { id: 'improved', text: 'What habits improved?', hint: 'And what made the difference' },
    { id: 'change', text: 'What should I change next month?', hint: 'One thing is enough' },
    { id: 'proud', text: 'What am I proud of?', hint: 'Say it plainly' },
    { id: 'priorities', text: 'What are my priorities for next month?', hint: 'Two or three' },
  ],
  yearly: [
    { id: 'sentence', text: 'This year in one sentence', hint: 'The truest one, not the best one' },
    { id: 'changed', text: 'How am I different from the person who began it?', hint: 'What they would notice first' },
    { id: 'thanks', text: 'Who helped me get here?', hint: 'Names' },
    { id: 'letter', text: 'A letter to the person who begins 2028', hint: 'What should they know?' },
  ],
};
/** Questions asked in an earlier version. They only appear where they were answered. */
export const EARLIER: Partial<Record<Span, Question[]>> = {
  monthly: [
    { id: 'goals', text: 'How far did my goals move?', hint: '' },
    { id: 'habits', text: 'Which habits held, and which slipped?', hint: '' },
    { id: 'health', text: 'How did my body do?', hint: '' },
    { id: 'study', text: 'What did I learn and build?', hint: '' },
    { id: 'memorable', text: 'What will I remember this month for?', hint: '' },
    { id: 'next', text: 'What do I want from next month?', hint: '' },
  ],
};
export const questionsFor = (span: Span, answers: Record<string, string>) => [...QUESTIONS[span], ...(EARLIER[span] ?? []).filter((q) => answers[q.id]?.trim())];
export const MOOD_OF: Record<Span, readonly string[]> = {
  daily: ['', 'A hard day', 'Uneven', 'All right', 'A good day', 'One to remember'],
  weekly: ['', 'A hard week', 'Uneven', 'All right', 'A good week', 'One to remember'],
  monthly: ['', 'A hard month', 'Uneven', 'All right', 'A good month', 'One to remember'],
  yearly: ['', 'A hard year', 'Uneven', 'All right', 'A good year', 'The year it changed'],
};

export const periodKey = (span: Span, date: DateKey, weekStart: WeekStart) => (span === 'daily' ? date : span === 'weekly' ? weekKey(date, weekStart) : span === 'monthly' ? date.slice(0, 7) : date.slice(0, 4));
export const reviewId = (span: Span, key: string) => `review:${span}:${key}`;
/** A day inside the period, to open it again from its key. */
export function dayOfKey(span: Span, key: string): DateKey {
  if (span === 'daily') return key;
  if (span === 'monthly') return `${key}-01`;
  if (span === 'yearly') return `${key}-12-31`;
  const [year, week] = key.split('-W') as [string, string];
  // the fourth of January is always in the first week; the Thursday of a week is always in its year
  const fourth = `${year}-01-04`;
  const weekdayOf = (new Date(`${fourth}T12:00:00Z`).getUTCDay() + 6) % 7;
  return addDays(fourth, (+week - 1) * 7 - weekdayOf + 3);
}

const blank = (span: Span, key: string) => ({ id: reviewId(span, key), period: span, key, answers: {}, rating: 0 });
export function answer(span: Span, key: string, answers: Record<string, string>, rating?: number) {
  const row = data().review_entries[reviewId(span, key)] ?? blank(span, key);
  // an emptied answer leaves no trace, so an untouched review never looks begun
  const all: Record<string, string> = { ...row.answers, ...answers };
  const next = Object.fromEntries(Object.entries(all).filter(([, v]) => v.trim()));
  put('review_entries', { ...row, answers: next, rating: rating ?? row.rating });
}
export const isBegun = (r: ReviewEntry | undefined) => !!r && (r.rating > 0 || Object.keys(r.answers).some((k) => k !== PAGE));

/** Where a review remembers the journal page made from it. */
const PAGE = '_page';
export const pageOf = (r: ReviewEntry | undefined) => (r?.answers[PAGE] && data().journal_entries[r.answers[PAGE]] ? r.answers[PAGE] : null);

/** Copies a review into the journal as a reflection. From then on the page is its own, so a second call only finds it. */
export function toJournal(span: 'weekly' | 'monthly', key: string, date: DateKey, title: string): string | null {
  const row = data().review_entries[reviewId(span, key)];
  const known = pageOf(row);
  if (known) return known;
  const written = questionsFor(span, row?.answers ?? {}).map((q) => ({ q: q.text, a: row?.answers[q.id]?.trim() ?? '' })).filter((x) => x.a);
  if (!written.length) return null;
  const html = written.map((x) => `<h3>${x.q}</h3>${textToHtml(x.a)}`).join('');
  const text = written.map((x) => `${x.q}\n\n${x.a}`).join('\n\n');
  const words = written.reduce((n, x) => n + x.a.split(/\s+/).length, 0);
  const page = writeEntry(date, text, { type: span, title, html, words });
  answer(span, key, { [PAGE]: page.id });
  return page.id;
}
