/**
 * Calendar arithmetic on plain `YYYY-MM-DD` keys.
 * Days are counted in UTC so daylight-saving changes can never add or drop one.
 */
export type DateKey = string;
export type MonthKey = string;
/** Local wall-clock moment, `YYYY-MM-DDTHH:mm`. Sorts correctly as text. */
export type Stamp = string;
export type WeekStart = 0 | 1;

export const YEAR = 2027;
export const FIRST_DAY: DateKey = `${YEAR}-01-01`;
export const LAST_DAY: DateKey = `${YEAR}-12-31`;
export const DAYS_IN_YEAR = 365;

const DAY = 86_400_000;

const utc = (key: DateKey) => Date.UTC(+key.slice(0, 4), +key.slice(5, 7) - 1, +key.slice(8, 10));
const keyOf = (ms: number): DateKey => new Date(ms).toISOString().slice(0, 10);
const pad = (n: number) => String(n).padStart(2, '0');

export const isDateKey = (v: unknown): v is DateKey => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && keyOf(utc(v)) === v;
export const addDays = (key: DateKey, n: number): DateKey => keyOf(utc(key) + n * DAY);
export const diffDays = (from: DateKey, to: DateKey): number => Math.round((utc(to) - utc(from)) / DAY);
/** 0 = Sunday ... 6 = Saturday */
export const weekday = (key: DateKey): number => new Date(utc(key)).getUTCDay();
export const dayOfYear = (key: DateKey): number => diffDays(`${key.slice(0, 4)}-01-01`, key) + 1;
export const daysLeft = (key: DateKey): number => diffDays(key, LAST_DAY);
export const inYear = (key: DateKey): boolean => key >= FIRST_DAY && key <= LAST_DAY;
export const clampToYear = (key: DateKey): DateKey => (key < FIRST_DAY ? FIRST_DAY : key > LAST_DAY ? LAST_DAY : key);

export const monthOf = (key: DateKey): MonthKey => key.slice(0, 7);
export const dayNumber = (key: DateKey): number => +key.slice(8, 10);
export const daysInMonth = (month: MonthKey): number => new Date(Date.UTC(+month.slice(0, 4), +month.slice(5, 7), 0)).getUTCDate();
export const monthStart = (month: MonthKey): DateKey => `${month}-01`;
export const monthEnd = (month: MonthKey): DateKey => `${month}-${pad(daysInMonth(month))}`;
export const addMonths = (month: MonthKey, n: number): MonthKey => {
  const total = +month.slice(0, 4) * 12 + (+month.slice(5, 7) - 1) + n;
  return `${Math.floor(total / 12)}-${pad((total % 12) + 1)}`;
};
export const MONTHS: MonthKey[] = Array.from({ length: 12 }, (_, i) => `${YEAR}-${pad(i + 1)}`);
export const quarterOf = (key: DateKey): number => Math.floor((+key.slice(5, 7) - 1) / 3) + 1;

export function range(from: DateKey, to: DateKey): DateKey[] {
  const out: DateKey[] = [];
  for (let t = utc(from), end = utc(to); t <= end; t += DAY) out.push(keyOf(t));
  return out;
}
export const monthDays = (month: MonthKey): DateKey[] => range(monthStart(month), monthEnd(month));
export const YEAR_DAYS: DateKey[] = range(FIRST_DAY, LAST_DAY);

export const weekStartOf = (key: DateKey, start: WeekStart): DateKey => addDays(key, -((weekday(key) - start + 7) % 7));
export const weekOf = (key: DateKey, start: WeekStart): DateKey[] => {
  const first = weekStartOf(key, start);
  return Array.from({ length: 7 }, (_, i) => addDays(first, i));
};
/** Whole weeks covering a month, including the neighbouring days that fill the grid. */
export const monthGrid = (month: MonthKey, start: WeekStart): DateKey[][] => {
  const weeks: DateKey[][] = [];
  for (let d = weekStartOf(monthStart(month), start); d <= monthEnd(month); d = addDays(d, 7)) weeks.push(weekOf(d, start));
  return weeks;
};

/** ISO week, taken from the middle of the shown week so it is the same whichever day weeks start on. */
export function weekKey(key: DateKey, start: WeekStart): string {
  const mid = addDays(weekStartOf(key, start), 3);
  const thursday = addDays(mid, 4 - (weekday(mid) || 7));
  const week = Math.floor(diffDays(`${thursday.slice(0, 4)}-01-01`, thursday) / 7) + 1;
  return `${thursday.slice(0, 4)}-W${pad(week)}`;
}
export const weekNumber = (key: DateKey, start: WeekStart): number => +weekKey(key, start).slice(6);

/* ---- wall-clock time -------------------------------------------------- */

export const toMinutes = (time: string): number => +time.slice(0, 2) * 60 + +time.slice(3, 5);
export const fromMinutes = (m: number): string => {
  const v = ((Math.round(m) % 1440) + 1440) % 1440;
  return `${pad(Math.floor(v / 60))}:${pad(v % 60)}`;
};
export const stamp = (key: DateKey, time: string): Stamp => `${key}T${time}`;
export function addMinutes(at: Stamp, minutes: number): Stamp {
  const d = new Date(utc(at.slice(0, 10)) + toMinutes(at.slice(11, 16)) * 60_000 + minutes * 60_000);
  return d.toISOString().slice(0, 16);
}
export const minutesBetween = (a: Stamp, b: Stamp): number =>
  diffDays(a.slice(0, 10), b.slice(0, 10)) * 1440 + toMinutes(b.slice(11, 16)) - toMinutes(a.slice(11, 16));

/** Bedtime and wake time for the morning of `wakeDay`; a bedtime later than waking belongs to the evening before. */
export function sleepSpan(wakeDay: DateKey, bedtime: string, wake: string): { from: Stamp; to: Stamp; minutes: number } {
  const crosses = toMinutes(bedtime) >= toMinutes(wake);
  const from = stamp(crosses ? addDays(wakeDay, -1) : wakeDay, bedtime);
  const to = stamp(wakeDay, wake);
  return { from, to, minutes: minutesBetween(from, to) };
}

/* ---- the instant, seen in a time zone --------------------------------- */

export interface Zoned {
  key: DateKey;
  time: string;
  hour: number;
  minute: number;
  second: number;
}
const zoneCache = new Map<string, Intl.DateTimeFormat>();
export function zoned(date: Date, timeZone?: string): Zoned {
  if (!timeZone) {
    return {
      key: `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`,
      time: `${pad(date.getHours())}:${pad(date.getMinutes())}`,
      hour: date.getHours(),
      minute: date.getMinutes(),
      second: date.getSeconds(),
    };
  }
  let fmt = zoneCache.get(timeZone);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat('en-CA', { timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
    zoneCache.set(timeZone, fmt);
  }
  const p: Record<string, string> = {};
  for (const part of fmt.formatToParts(date)) p[part.type] = part.value;
  return { key: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}`, hour: +p.hour!, minute: +p.minute!, second: +p.second! };
}

/* ---- words ------------------------------------------------------------ */

const LOCALE = 'en-US';
const fmtCache = new Map<string, Intl.DateTimeFormat>();
function format(key: DateKey, options: Intl.DateTimeFormatOptions): string {
  const id = JSON.stringify(options);
  let f = fmtCache.get(id);
  if (!f) fmtCache.set(id, (f = new Intl.DateTimeFormat(LOCALE, { ...options, timeZone: 'UTC' })));
  return f.format(utc(key));
}
export const longDate = (key: DateKey) => format(key, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
export const fullDate = (key: DateKey) => format(key, { weekday: 'long', month: 'long', day: 'numeric' });
export const mediumDate = (key: DateKey) => format(key, { weekday: 'short', month: 'short', day: 'numeric' });
export const shortDate = (key: DateKey) => format(key, { month: 'short', day: 'numeric' });
export const plainDate = (key: DateKey) => format(key, { month: 'long', day: 'numeric' });
export const weekdayName = (key: DateKey, width: 'long' | 'short' | 'narrow' = 'long') => format(key, { weekday: width });
export const monthName = (month: MonthKey, width: 'long' | 'short' | 'narrow' = 'long') => format(monthStart(month), { month: width });
/** Weekday headings in display order. */
export const weekdayLabels = (start: WeekStart, width: 'long' | 'short' | 'narrow' = 'short') =>
  Array.from({ length: 7 }, (_, i) => format(addDays('2027-01-03', (i + start) % 7), { weekday: width }));

/** The same, for the middle of a sentence: today and tomorrow, but still Tuesday. */
export const inWords = (key: DateKey, today: DateKey) => relativeDay(key, today).replace(/^(Today|Tomorrow|Yesterday)$/, (w) => w.toLowerCase());
export function relativeDay(key: DateKey, today: DateKey): string {
  const d = diffDays(today, key);
  if (d === 0) return 'Today';
  if (d === 1) return 'Tomorrow';
  if (d === -1) return 'Yesterday';
  if (d > 1 && d < 7) return weekdayName(key);
  return mediumDate(key);
}
export const daysAway = (key: DateKey, today: DateKey): string => {
  const d = diffDays(today, key);
  if (d === 0) return 'today';
  if (d === 1) return 'tomorrow';
  if (d === -1) return 'yesterday';
  return d > 0 ? `in ${d} days` : `${-d} days ago`;
};

export type TimeFormat = '12h' | '24h';
export function clockTime(time: string, fmt: TimeFormat): string {
  if (fmt === '24h') return time;
  const h = +time.slice(0, 2);
  return `${h % 12 || 12}:${time.slice(3, 5)} ${h < 12 ? 'AM' : 'PM'}`;
}
export function duration(minutes: number): string {
  const m = Math.round(minutes);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  return m % 60 ? `${h}h ${m % 60}m` : `${h}h`;
}
export const hours = (minutes: number, digits = 1): string => (minutes / 60).toFixed(digits).replace(/\.0$/, '');
