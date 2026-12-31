import { LAST_DAY, type DateKey } from '../lib/dates';
import { occurrences } from '../lib/recurrence';
import { rows } from '../data/store';
import { occurrenceId, type Diary } from './diary';
import type { Goal, Milestone, Task, TaskOccurrence } from '../data/types';

export interface Unit {
  id: string;
  label: string;
  kind: 'milestone' | 'tasks';
  /** 0 to 1 */
  value: number;
  done: boolean;
}
export interface GoalProgress {
  value: number;
  percent: number;
  units: Unit[];
  milestones: Milestone[];
  milestonesDone: number;
  tasks: { task: Task; value: number }[];
  /** Nothing to measure yet. */
  unmeasured: boolean;
}

/** Whole numbers only; 100 is reserved for actually finished. */
export const toPercent = (v: number) => (v >= 1 ? 100 : Math.min(99, Math.floor(v * 100 + 1e-9)));
const mean = (list: number[]) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : 0);

export const milestonesOf = (diary: Diary, goalId: string) =>
  rows<'goal_milestones'>(diary.t.goal_milestones).filter((m) => m.goalId === goalId).sort((a, b) => a.order - b.order || (a.createdAt < b.createdAt ? -1 : 1));
export const tasksOfGoal = (diary: Diary, goalId: string) => rows<'tasks'>(diary.t.tasks).filter((t) => t.goalId === goalId);

/** How far along one linked task is. A repeating task is the share of its days, up to the goal's date, that are done. */
export function taskValue(diary: Diary, task: Task, goal: Goal): number {
  if (!task.repeat) return task.done ? 1 : 0;
  const to = goal.targetDate < LAST_DAY ? goal.targetDate : LAST_DAY;
  const days = occurrences(task.date, task.repeat, task.date, to);
  let done = 0;
  let total = 0;
  for (const d of days) {
    const occ = diary.t.task_occurrences[occurrenceId(task.id, d)] as TaskOccurrence | undefined;
    if (occ?.skipped) continue;
    total++;
    if (occ?.done) done++;
  }
  return total ? done / total : 0;
}

/** A finished milestone counts fully; an open one counts for the steps and tasks done inside it. */
export function milestoneValue(diary: Diary, m: Milestone, goal: Goal): number {
  if (m.done) return 1;
  const parts = [...m.steps.map((s) => (s.done ? 1 : 0)), ...tasksOfGoal(diary, goal.id).filter((t) => t.milestoneId === m.id).map((t) => taskValue(diary, t, goal))];
  return parts.length ? Math.min(0.99, mean(parts)) : 0;
}

/**
 * Progress is the plain average of the goal's milestones. Tasks linked to the goal but to no
 * milestone count together as one more. Nothing else moves it.
 */
export function goalProgress(diary: Diary, goal: Goal): GoalProgress {
  const milestones = milestonesOf(diary, goal.id);
  const linked = tasksOfGoal(diary, goal.id).map((task) => ({ task, value: taskValue(diary, task, goal) }));
  const known = new Set(milestones.map((m) => m.id));
  const loose = linked.filter(({ task }) => !task.milestoneId || !known.has(task.milestoneId));
  const units: Unit[] = milestones.map((m) => ({ id: m.id, label: m.title, kind: 'milestone', value: milestoneValue(diary, m, goal), done: m.done }));
  if (loose.length) {
    const value = mean(loose.map((l) => l.value));
    units.push({ id: 'tasks', label: loose.length === 1 ? '1 linked task' : `${loose.length} linked tasks`, kind: 'tasks', value, done: value === 1 });
  }
  const value = goal.status === 'completed' ? 1 : mean(units.map((u) => u.value));
  return { value, percent: toPercent(value), units, milestones, milestonesDone: milestones.filter((m) => m.done).length, tasks: linked, unmeasured: !units.length && goal.status !== 'completed' };
}

/** Where the goal ought to be if progress were spread evenly between its dates. */
export function expectedBy(goal: Goal, today: DateKey): number {
  const a = Date.parse(goal.startDate);
  const b = Date.parse(goal.targetDate);
  const t = Date.parse(today);
  if (b <= a) return t >= b ? 1 : 0;
  return Math.max(0, Math.min(1, (t - a) / (b - a)));
}
