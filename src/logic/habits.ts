import { addDays, range, weekday, weekOf, weekStartOf, type DateKey, type WeekStart } from '../lib/dates';
import type { Habit, HabitLog, Settings } from '../data/types';

export type HabitDays = Map<DateKey, HabitLog>;
const cache = new WeakMap<object, Map<string, HabitDays>>();

/** Logs grouped by habit, then by day. */
export function groupHabitLogs(table: Record<string, HabitLog>): Map<string, HabitDays> {
  let map = cache.get(table);
  if (!map) {
    map = new Map();
    for (const log of Object.values(table)) {
      let days = map.get(log.habitId);
      if (!days) map.set(log.habitId, (days = new Map()));
      days.set(log.date, log);
    }
    cache.set(table, map);
  }
  return map;
}
/** One record per habit per day, by construction. */
export const habitLogId = (habitId: string, day: DateKey) => `${habitId}:${day}`;

export const pausedOn = (h: Habit, day: DateKey) => h.pauses.some((p) => day >= p.from && (!p.to || day <= p.to));
/** Put away already. A habit can also be set to end on a later day, and is kept until then. */
export const isArchived = (h: Habit, today: DateKey) => !!h.archivedOn && h.archivedOn <= today;
export const activeOn = (h: Habit, day: DateKey) => day >= h.startDate && !(h.archivedOn && day >= h.archivedOn) && !pausedOn(h, day);
/** Flexible habits (n times a week) may be done any day and are never "due" on a particular one. */
export const isFlexible = (h: Habit) => h.frequency.kind === 'weekly';
export const scheduledOn = (h: Habit, day: DateKey) => activeOn(h, day) && (h.frequency.kind !== 'weekdays' || h.frequency.days.includes(weekday(day)));

export const doneInWeek = (days: HabitDays | undefined, day: DateKey, start: WeekStart) => weekOf(day, start).filter((d) => days?.get(d)?.status === 'done').length;

export interface Streak {
  current: number;
  best: number;
  unit: 'day' | 'week';
}

/**
 * Streaks forgive: a skipped or paused day neither breaks nor extends one, and today only counts once it is done.
 */
export function streakOf(h: Habit, days: HabitDays | undefined, today: DateKey, start: WeekStart): Streak {
  if (today < h.startDate) return { current: 0, best: 0, unit: isFlexible(h) ? 'week' : 'day' };
  let run = 0;
  let best = 0;
  if (h.frequency.kind === 'weekly') {
    const { times } = h.frequency;
    const thisWeek = weekStartOf(today, start);
    for (let w = weekStartOf(h.startDate, start); w <= thisWeek; w = addDays(w, 7)) {
      const week = weekOf(w, start);
      const met = week.filter((d) => days?.get(d)?.status === 'done').length >= times;
      const active = week.some((d) => activeOn(h, d));
      if (met) run++;
      else if (w !== thisWeek && active) run = 0;
      best = Math.max(best, run);
    }
    return { current: run, best, unit: 'week' };
  }
  for (const d of range(h.startDate, today)) {
    const status = days?.get(d)?.status;
    if (status === 'done') run++;
    else if (scheduledOn(h, d) && status !== 'skipped' && d !== today) run = 0;
    best = Math.max(best, run);
  }
  return { current: run, best, unit: 'day' };
}

export type HabitRules = Pick<Settings, 'weekStart' | 'skipsAreRest'>;
export interface HabitCount {
  /** Done out of scheduled, from 0 to 1, or null when nothing was scheduled. */
  rate: number | null;
  done: number;
  scheduled: number;
}
/**
 * The one calculation behind every habit percentage: completed scheduled habits out of all scheduled habits.
 * Today counts from its morning, a skip is never a completion, and doing more than was asked is not more than everything.
 */
export function habitRate(h: Habit, days: HabitDays | undefined, from: DateKey, to: DateKey, today: DateKey, rules: HabitRules): HabitCount {
  const first = from > h.startDate ? from : h.startDate;
  const last = to < today ? to : today;
  let done = 0;
  let scheduled = 0;
  const total = (): HabitCount => ({ rate: scheduled ? done / scheduled : null, done, scheduled });
  if (first > last) return total();
  const rest = (d: DateKey) => rules.skipsAreRest && days?.get(d)?.status === 'skipped';
  if (h.frequency.kind === 'weekly') {
    // each week asks for its number of times; a part of a week asks for its fair share, rounded up
    for (let w = weekStartOf(first, rules.weekStart); w <= last; w = addDays(w, 7)) {
      const week = weekOf(w, rules.weekStart).filter((d) => d >= first && d <= last);
      const kept = week.filter((d) => days?.get(d)?.status === 'done').length;
      const active = week.filter((d) => days?.get(d)?.status === 'done' || (activeOn(h, d) && !rest(d))).length;
      const asked = Math.max(Math.ceil((active * h.frequency.times) / 7 - 1e-9), kept ? 1 : 0);
      scheduled += asked;
      done += Math.min(kept, asked);
    }
    return total();
  }
  for (const d of range(first, last)) {
    if (days?.get(d)?.status === 'done') {
      done++;
      scheduled++;
    } else if (scheduledOn(h, d) && !rest(d)) scheduled++;
  }
  return total();
}
/** Several habits together, counted the same way. */
export function addUp(counts: readonly HabitCount[]): HabitCount {
  const done = counts.reduce((n, c) => n + c.done, 0);
  const scheduled = counts.reduce((n, c) => n + c.scheduled, 0);
  return { rate: scheduled ? done / scheduled : null, done, scheduled };
}

export function describeFrequency(h: Pick<Habit, 'frequency'>): string {
  const f = h.frequency;
  if (f.kind === 'daily') return 'Every day';
  if (f.kind === 'weekly') return f.times === 1 ? 'Once a week' : `${f.times} times a week`;
  const days = [...f.days].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
  if (days.length === 7) return 'Every day';
  if (days.length === 5 && !days.includes(0) && !days.includes(6)) return 'Weekdays';
  if (days.length === 2 && days.includes(0) && days.includes(6)) return 'Weekends';
  return days.map((d) => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d]).join(', ');
}
