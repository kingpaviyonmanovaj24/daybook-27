/** Turns what has actually been done into a position on the mountain. */
import { addDays, dayOfYear, diffDays, LAST_DAY, type DateKey } from '../lib/dates';
import { HORIZON } from '../data/constants';
import { rows } from '../data/store';
import { goalProgress, milestoneValue, toPercent, type GoalProgress } from './goals';
import type { Diary } from './diary';
import type { Goal } from '../data/types';

export const STAGES = [
  { from: 0, to: 10, name: 'Starting the journey' },
  { from: 11, to: 25, name: 'First steps' },
  { from: 26, to: 40, name: 'Climbing steadily' },
  { from: 41, to: 60, name: 'Reaching the middle elevation' },
  { from: 61, to: 80, name: 'Approaching the summit' },
  { from: 81, to: 99, name: 'Almost there' },
  { from: 100, to: 100, name: 'Summit reached' },
] as const;
export type StageIndex = 0 | 1 | 2 | 3 | 4 | 5 | 6;
export const stageAt = (percent: number): StageIndex => Math.max(0, STAGES.findIndex((s) => percent >= s.from && percent <= s.to)) as StageIndex;

export interface Waypoint {
  id: string;
  title: string;
  /** What kind of thing it is, in words. */
  kind: string;
  value: number;
  done: boolean;
  date: DateKey | null;
  to?: string;
}
export interface Journey {
  mode: 'day' | 'year';
  progress: number;
  percent: number;
  stage: StageIndex;
  waypoints: Waypoint[];
  done: Waypoint[];
  current: Waypoint | null;
  remaining: Waypoint[];
  /** Where along the trail each finished step planted its flag. */
  flags: { at: number; title: string }[];
  empty: boolean;
}

/** Today's climb: every task planned for the day, every habit due, and any one-day goal. Each is one equal step. */
export function dayJourney(diary: Diary, date: DateKey): Journey {
  const day = diary.day(date);
  const points: Waypoint[] = [
    ...day.tasks.map((t) => ({ id: t.key, title: t.task.title, kind: 'Task', value: t.done ? 1 : 0, done: t.done, date, to: `/today/${date}` })),
    // flexible habits and rest are not steps until they are done; anything else planned for the day is
    ...day.habits.filter((h) => h.status === 'done' || (!h.flexible && !(h.status === 'skipped' && diary.settings.skipsAreRest))).map((h) => ({ id: h.habit.id, title: h.habit.name, kind: 'Habit', value: h.status === 'done' ? 1 : 0, done: h.status === 'done', date, to: '/habits' })),
    ...rows<'goals'>(diary.t.goals).filter((g) => g.horizon === 'daily' && g.targetDate === date && g.status !== 'archived').map((g) => {
      const { value } = goalProgress(diary, g);
      return { id: g.id, title: g.title, kind: 'Daily goal', value, done: value >= 1, date, to: `/goals/${g.id}` };
    }),
  ];
  const progress = points.length ? points.reduce((n, p) => n + p.value, 0) / points.length : 0;
  const done = points.filter((p) => p.done);
  return finish('day', points, progress, done.map((p, i) => ({ at: (i + 1) / points.length, title: p.title })));
}

export interface YearShare {
  goal: Goal;
  progress: GoalProgress;
  weight: number;
  /** This goal's part of the whole mountain, 0 to 1. */
  share: number;
}

/** Every 2027 goal that has not been archived, and how much of the mountain it is. Longer goals weigh more. */
export function yearShares(diary: Diary): YearShare[] {
  const goals = rows<'goals'>(diary.t.goals).filter((g) => g.status !== 'archived');
  const total = goals.reduce((n, g) => n + HORIZON[g.horizon].weight, 0);
  return goals
    .map((goal) => ({ goal, progress: goalProgress(diary, goal), weight: HORIZON[goal.horizon].weight, share: total ? HORIZON[goal.horizon].weight / total : 0 }))
    .sort((a, b) => b.weight - a.weight || (a.goal.targetDate < b.goal.targetDate ? -1 : 1));
}

export function yearJourney(diary: Diary): Journey {
  const shares = yearShares(diary);
  const progress = shares.reduce((n, s) => n + s.share * s.progress.value, 0);
  const points: (Waypoint & { size: number; finishedOn: string })[] = shares.flatMap(({ goal, progress: p, share }) => {
    const to = `/goals/${goal.id}`;
    if (!p.milestones.length) return [{ id: goal.id, title: goal.title, kind: `${HORIZON[goal.horizon].label} goal`, value: p.value, done: p.value >= 1, date: goal.targetDate, to, size: share, finishedOn: goal.completedOn ?? '' }];
    return p.milestones.map((m) => ({
      id: m.id, title: m.title, kind: goal.title, value: goal.status === 'completed' ? 1 : milestoneValue(diary, m, goal), done: m.done || goal.status === 'completed',
      date: m.dueDate ?? goal.targetDate, to, size: share / Math.max(1, p.units.length), finishedOn: m.completedOn ?? goal.completedOn ?? '',
    }));
  });
  points.sort((a, b) => ((a.date ?? LAST_DAY) < (b.date ?? LAST_DAY) ? -1 : (a.date ?? LAST_DAY) > (b.date ?? LAST_DAY) ? 1 : 0));
  // flags stand where the climb had reached when each milestone was finished
  let at = 0;
  const flags = points.filter((p) => p.done).sort((a, b) => (a.finishedOn < b.finishedOn ? -1 : 1)).map((p) => ({ at: Math.min(progress, (at += p.size)), title: p.title }));
  return finish('year', points, progress, flags);
}

function finish(mode: Journey['mode'], waypoints: Waypoint[], progress: number, flags: Journey['flags']): Journey {
  const percent = toPercent(progress);
  const open = waypoints.filter((p) => !p.done);
  // the current step is the one already begun, otherwise the next in line
  const current = open.find((p) => p.value > 0) ?? open[0] ?? null;
  return { mode, progress, percent, stage: stageAt(percent), waypoints, done: waypoints.filter((p) => p.done), current, remaining: open.filter((p) => p !== current), flags, empty: !waypoints.length };
}

/** When the year's climb would finish at the pace so far. Silent until there is enough to go on. */
export function projectedFinish(progress: number, today: DateKey): { date: DateKey; late: boolean } | null {
  const elapsed = dayOfYear(today);
  if (elapsed < 14 || progress <= 0 || progress >= 1) return null;
  const date = addDays(today, Math.ceil(((1 - progress) / progress) * elapsed));
  return { date, late: diffDays(date, LAST_DAY) < 0 };
}
