import { addDays, diffDays, daysInMonth, monthOf, range, weekday, weekStartOf, weekdayName, shortDate, type DateKey } from './dates';

export interface Recurrence {
  freq: 'daily' | 'weekly' | 'monthly' | 'yearly';
  /** every n days / weeks / months / years */
  interval: number;
  /** weekly only: 0 = Sunday ... 6 = Saturday; empty means the weekday of the first occurrence */
  weekdays?: number[];
  /** last day it can fall on */
  until?: DateKey;
}

const monthsApart = (a: DateKey, b: DateKey) => (+b.slice(0, 4) - +a.slice(0, 4)) * 12 + (+b.slice(5, 7) - +a.slice(5, 7));
/** The 31st falls back to the last day of shorter months; 29 February to the 28th. */
const sameDayOfMonth = (start: DateKey, day: DateKey) => +day.slice(8, 10) === Math.min(+start.slice(8, 10), daysInMonth(monthOf(day)));

/** Does something that began on `start` and repeats by `rule` fall on `day`? */
export function occursOn(start: DateKey, rule: Recurrence | null | undefined, day: DateKey): boolean {
  if (!rule) return start === day;
  if (day < start || (rule.until && day > rule.until)) return false;
  const every = Math.max(1, Math.floor(rule.interval) || 1);
  switch (rule.freq) {
    case 'daily':
      return diffDays(start, day) % every === 0;
    case 'weekly': {
      const days = rule.weekdays?.length ? rule.weekdays : [weekday(start)];
      if (!days.includes(weekday(day))) return false;
      return (diffDays(weekStartOf(start, 1), weekStartOf(day, 1)) / 7) % every === 0;
    }
    case 'monthly':
      return sameDayOfMonth(start, day) && monthsApart(start, day) % every === 0;
    case 'yearly':
      return monthsApart(start, day) % (12 * every) === 0 && sameDayOfMonth(start, day);
  }
}

export function occurrences(start: DateKey, rule: Recurrence | null | undefined, from: DateKey, to: DateKey): DateKey[] {
  if (!rule) return start >= from && start <= to ? [start] : [];
  const first = from > start ? from : start;
  const last = rule.until && rule.until < to ? rule.until : to;
  return first > last ? [] : range(first, last).filter((d) => occursOn(start, rule, d));
}

export function nextOccurrence(start: DateKey, rule: Recurrence | null | undefined, from: DateKey, horizon = 400): DateKey | null {
  if (!rule) return start >= from ? start : null;
  for (let d = from > start ? from : start, i = 0; i < horizon; d = addDays(d, 1), i++) {
    if (rule.until && d > rule.until) return null;
    if (occursOn(start, rule, d)) return d;
  }
  return null;
}

const ordinal = (n: number) => {
  const t = n % 100;
  return `${n}${t > 10 && t < 14 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')}`;
};

export function describeRecurrence(rule: Recurrence | null | undefined, start: DateKey): string {
  if (!rule) return 'Does not repeat';
  const n = Math.max(1, rule.interval || 1);
  let text: string;
  if (rule.freq === 'daily') text = n === 1 ? 'Every day' : `Every ${n} days`;
  else if (rule.freq === 'weekly') {
    const days = [...(rule.weekdays?.length ? rule.weekdays : [weekday(start)])].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
    const isWeekdays = days.length === 5 && !days.includes(0) && !days.includes(6);
    const names = days.length === 7 ? 'every day' : isWeekdays ? 'weekdays' : days.map((d) => weekdayName(addDays('2027-01-03', d), 'short')).join(', ');
    text = n === 1 ? (days.length === 7 ? 'Every day' : isWeekdays ? 'Every weekday' : `Weekly on ${names}`) : `Every ${n} weeks on ${names}`;
  } else if (rule.freq === 'monthly') text = `${n === 1 ? 'Monthly' : `Every ${n} months`} on the ${ordinal(+start.slice(8, 10))}`;
  else text = `Every year on ${shortDate(start)}`;
  return rule.until ? `${text}, until ${shortDate(rule.until)}` : text;
}
