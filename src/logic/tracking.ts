/** Gathers what the tracking pages draw. No page makes up a number: everything here is read from the diary. */
import { local } from '../lib/clock';
import { addDays, FIRST_DAY, inYear, minutesBetween, monthDays, MONTHS, stamp, weekOf, type DateKey, type MonthKey } from '../lib/dates';
import { rows } from '../data/store';
import type { Goal } from '../data/types';
import type { Diary } from './diary';
import { goalProgress } from './goals';

/* ---- one day, hour by hour ---------------------------------------------- */

export interface Mark {
  id: string;
  /** Minutes from midnight. */
  from: number;
  /** The same as `from` for things that happen at a moment. */
  to: number;
  label: string;
}
export interface Lane {
  id: 'sleep' | 'focus' | 'study' | 'tasks' | 'water' | 'journal';
  label: string;
  tint: string;
  marks: Mark[];
}
const DAY = 1440;
export function lanesOf(diary: Diary, date: DateKey): Lane[] {
  const day = diary.day(date);
  const midnight = stamp(date, '00:00');
  const minute = (at: string) => minutesBetween(midnight, at);
  /** Where a moment recorded by the clock falls on this day, or null when it belongs to another. */
  const moment = (iso: string) => {
    const z = local(iso);
    return z.key === date ? minute(stamp(z.key, z.time)) : null;
  };
  const clip = (id: string, a: number, b: number, label: string): Mark[] => (b <= 0 || a >= DAY ? [] : [{ id, from: Math.max(0, a), to: Math.min(DAY, b), label }]);
  const next = addDays(date, 1);
  const nights = [day.sleep, inYear(next) && next <= diary.today ? diary.day(next).sleep : null];
  const points = (list: { id: string; at: number | null; label: string }[]): Mark[] => list.filter((x) => x.at !== null).map((x) => ({ id: x.id, from: x.at!, to: x.at!, label: x.label }));
  return [
    { id: 'sleep', label: 'Sleep', tint: 'blue', marks: nights.flatMap((n) => (n ? clip(n.id, minute(n.bedtime), minute(n.wake), 'Asleep') : [])) },
    { id: 'focus', label: 'Focus', tint: 'amber', marks: day.focus.flatMap((f) => clip(f.id, minute(f.startedAt), minute(f.endedAt), f.label || 'Focus')) },
    { id: 'study', label: 'Study', tint: 'clay', marks: day.study.flatMap((s) => (s.start && s.actual ? clip(s.id, minute(stamp(date, s.start)), minute(stamp(date, s.start)) + s.actual, s.title || 'Study') : [])) },
    { id: 'tasks', label: 'Tasks', tint: 'sage', marks: points(day.tasks.filter((t) => t.done && t.completedAt).map((t) => ({ id: t.key, at: moment(t.completedAt!), label: t.task.title }))) },
    { id: 'water', label: 'Water', tint: 'blue', marks: points(day.waterLogs.map((w) => ({ id: w.id, at: minute(stamp(date, w.time)), label: `${w.ml} ml` }))) },
    { id: 'journal', label: 'Journal', tint: 'rose', marks: points(day.entries.map((e) => ({ id: e.id, at: moment(e.createdAt), label: 'Wrote a page' }))) },
  ];
}

/** Goals that something was done for on a day: a finished task, linked focus or a milestone. */
export function goalsTouched(diary: Diary, date: DateKey): { goal: Goal; by: string[] }[] {
  const day = diary.day(date);
  const found = new Map<string, string[]>();
  const add = (id: string | null | undefined, how: string) => {
    if (id && diary.t.goals[id]) found.set(id, [...(found.get(id) ?? []), how]);
  };
  for (const t of day.tasks) if (t.done) add(t.task.goalId, t.task.title);
  for (const f of day.focus) add(f.linkType === 'goal' ? f.linkId : f.linkType === 'task' && f.linkId ? diary.t.tasks[f.linkId]?.goalId : null, 'focused time');
  for (const m of rows<'goal_milestones'>(diary.t.goal_milestones)) if (m.done && m.completedOn === date) add(m.goalId, m.title);
  return [...found].map(([id, by]) => ({ goal: diary.t.goals[id]!, by: [...new Set(by)] }));
}

/* ---- weeks and months --------------------------------------------------- */

/** The weeks of a month, each cut to the days that belong to it. */
export function weeksOfMonth(month: MonthKey, start: Diary['settings']['weekStart']): DateKey[][] {
  const weeks = new Map<DateKey, DateKey[]>();
  for (const d of monthDays(month)) {
    const first = weekOf(d, start)[0]!;
    weeks.set(first, [...(weeks.get(first) ?? []), d]);
  }
  return [...weeks.values()];
}

export type Measure = 'tasks' | 'focus' | 'study' | 'habits' | 'journal' | 'problems';
export const MEASURES: { id: Measure; label: string; explains: string; tint: string; unit: 'count' | 'minutes' | 'percent' }[] = [
  { id: 'tasks', label: 'Tasks', explains: 'Tasks finished in each month.', tint: 'sage', unit: 'count' },
  { id: 'focus', label: 'Focus', explains: 'Focused time in each month, from finished and kept sessions.', tint: 'amber', unit: 'minutes' },
  { id: 'study', label: 'Study', explains: 'Study time logged for placement preparation.', tint: 'clay', unit: 'minutes' },
  { id: 'habits', label: 'Habits', explains: 'Habits kept out of habits due, in percent.', tint: 'sage', unit: 'percent' },
  { id: 'journal', label: 'Journal', explains: 'Pages written in each month.', tint: 'rose', unit: 'count' },
  { id: 'problems', label: 'Problems', explains: 'Coding problems solved in each month.', tint: 'blue', unit: 'count' },
];
export function byMonth(diary: Diary): { month: MonthKey; values: Record<Measure, number | null> }[] {
  return MONTHS.map((month) => {
    const days = monthDays(month).filter((d) => d <= diary.today).map((d) => diary.day(d));
    const sum = (pick: (d: (typeof days)[number]) => number) => days.reduce((n, d) => n + pick(d), 0);
    const due = sum((d) => (d.date === diary.today ? d.habitsDone : d.habitsDue));
    if (!days.length) return { month, values: { tasks: null, focus: null, study: null, habits: null, journal: null, problems: null } };
    return {
      month,
      values: {
        tasks: sum((d) => d.tasksDone),
        focus: sum((d) => d.focusMinutes),
        study: sum((d) => d.studyMinutes),
        habits: due ? Math.round((sum((d) => d.habitsDone) / due) * 100) : null,
        journal: sum((d) => d.entries.length),
        problems: sum((d) => d.problems.filter((p) => p.status === 'solved').length),
      },
    };
  });
}

/** Goals that were open at some point in a stretch of days, with where they stand now. */
export const goalsDuring = (diary: Diary, from: DateKey, to: DateKey) =>
  rows<'goals'>(diary.t.goals)
    .filter((g) => g.status !== 'archived' && g.startDate <= to && (g.status !== 'completed' || (g.completedOn ?? FIRST_DAY) >= from))
    .sort((a, b) => a.order - b.order)
    .map((goal) => ({ goal, percent: goalProgress(diary, goal).percent }));
