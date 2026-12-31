/** The year as one picture: what each dot shows, and the figures drawn from all of them. */
import { duration, fullDate, MONTHS, monthDays, YEAR_DAYS, type DateKey, type MonthKey } from '../lib/dates';
import { MOOD } from '../data/constants';
import type { Settings } from '../data/types';
import type { Day, Diary } from './diary';
import { lensValue, levelOf, scoreDay, statusOf, STATUS_LABEL, type DayStatus, type Lens, type Level } from './score';

export interface Dot {
  date: DateKey;
  status: DayStatus;
  value: number | null;
  level: Level;
  /** A CSS colour, or null when there is nothing to colour. */
  color: string | null;
  /** Share of the cell the dot fills. Fuller days are also larger, so colour is never the only cue. */
  size: number;
  complete: boolean;
  milestone: boolean;
  /** The whole dot in one sentence. */
  words: string;
}

const SIZE: Record<Level, number> = { 0: 0.3, 1: 0.52, 2: 0.65, 3: 0.78, 4: 0.92 };
const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** What a lens has to say about a day, in words. */
export function lensWords(day: Day, lens: Lens, s: Settings): string {
  const value = lensValue(day, lens, s);
  switch (lens) {
    case 'productivity':
      return value === null ? (day.logged ? 'Noted, nothing to score' : 'Nothing recorded') : `Activity score ${value} of 100`;
    case 'health':
      return value === null ? 'No health records' : `${value}% of your health targets`;
    case 'habits':
      return value === null ? 'No habits marked' : `${day.habitsDone} of ${count(day.habitsDue, 'habit')} done`;
    case 'focus':
      return value === null ? 'No focused time recorded' : `${duration(day.focusMinutes)} focused`;
    case 'placement': {
      if (value === null) return 'No study recorded';
      const solved = day.problems.filter((p) => p.status === 'solved').length;
      return [day.studyMinutes > 0 && `${duration(day.studyMinutes)} of study`, solved > 0 && `${count(solved, 'problem')} solved`].filter(Boolean).join(', ') || 'Problems attempted';
    }
    case 'mood':
      return day.mood ? MOOD[day.mood.mood].label : 'No mood chosen';
  }
}

export function dotOf(diary: Diary, date: DateKey, lens: Lens): Dot {
  const s = diary.settings;
  const day = diary.day(date);
  const status = statusOf(day, diary.today);
  const milestone = day.milestones.length > 0;
  const base = { date, status, milestone, complete: false };
  if (status === 'future') return { ...base, value: null, level: 0, color: null, size: 0.18, words: `${fullDate(date)}. Still ahead.` };
  const value = lensValue(day, lens, s);
  const words = `${fullDate(date)}. ${status === 'rest' ? 'Rest day. ' : ''}${status === 'unmarked' && lens === 'productivity' ? STATUS_LABEL.unmarked : lensWords(day, lens, s)}.${milestone ? ` Milestone: ${day.milestones.join(', ')}.` : ''}`;
  if (value === null) return { ...base, value, level: 0, color: null, size: status === 'unmarked' ? 0.42 : status === 'rest' ? 0.6 : SIZE[0], words };
  if (lens === 'mood') return { ...base, value, level: 4, color: MOOD[day.mood!.mood].tint, size: 0.86, words };
  const level = levelOf(value, s.score.levels);
  return { ...base, value, level, color: `var(--level-${level})`, size: SIZE[level], complete: lens === 'productivity' && status === 'complete', words };
}

export interface YearStats {
  /** Days that have begun. */
  elapsed: number;
  active: number;
  rest: number;
  planned: number;
  finished: number;
  /** Finished tasks and habits out of everything planned so far. */
  completion: number | null;
  streak: { best: number; current: number };
  focusMinutes: number;
  /** Highest average score among months with at least five active days. */
  bestMonth: { month: MonthKey; score: number } | null;
  /** Active days out of the days that were not marked as rest. */
  consistency: number | null;
  months: { month: MonthKey; active: number; score: number | null; milestones: number }[];
}
export const MONTH_NEEDS = 5;

export function yearStats(diary: Diary, started = true): YearStats {
  const s = diary.settings;
  const days = started ? YEAR_DAYS.filter((d) => d <= diary.today).map((d) => diary.day(d)) : [];
  let active = 0;
  let rest = 0;
  let planned = 0;
  let finished = 0;
  let focusMinutes = 0;
  let run = 0;
  let best = 0;
  for (const d of days) {
    const today = d.date === diary.today;
    if (d.logged) active += 1;
    if (d.note?.rest) rest += 1;
    planned += d.tasksPlanned;
    finished += d.tasksDone;
    focusMinutes += d.focusMinutes;
    // a rest day neither adds to a run nor ends it
    if (d.logged) run += 1;
    else if (!d.note?.rest && !today) run = 0;
    best = Math.max(best, run);
  }
  if (started && days.length) {
    const habits = diary.habitTotals(YEAR_DAYS[0]!, diary.today);
    planned += habits.scheduled;
    finished += habits.done;
  }
  const months = MONTHS.map((month) => {
    const list = started ? monthDays(month).filter((d) => d <= diary.today).map((d) => diary.day(d)) : [];
    const logged = list.filter((d) => d.logged);
    const scored = list.filter((d) => d.scored);
    return {
      month,
      active: logged.length,
      score: scored.length ? Math.round(scored.reduce((n, d) => n + scoreDay(d, s).value, 0) / scored.length) : null,
      milestones: list.reduce((n, d) => n + d.milestones.length, 0),
    };
  });
  const ranked = months.filter((m) => m.active >= MONTH_NEEDS && m.score !== null).sort((a, b) => b.score! - a.score!);
  // today only joins the count once something is recorded for it
  const last = days.at(-1);
  const counted = days.length - (last && !last.logged && !last.note?.rest ? 1 : 0);
  const restOnly = days.filter((d) => d.note?.rest && !d.logged).length;
  return {
    elapsed: days.length, active, rest, planned, finished,
    completion: planned ? finished / planned : null,
    streak: { best, current: run },
    focusMinutes,
    bestMonth: ranked[0] ? { month: ranked[0].month, score: ranked[0].score! } : null,
    consistency: counted - restOnly > 0 ? active / (counted - restOnly) : null,
    months,
  };
}
