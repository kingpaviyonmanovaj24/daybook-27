/** What a date has on it, reduced to one small mark per kind of thing. */
import { rows, type Tables } from '../../data/store';
import type { DateKey } from '../../lib/dates';
import type { Diary } from '../../logic/diary';
import type { Tint } from '../../data/types';

export type Layer = 'tasks' | 'health' | 'placement' | 'events' | 'habits' | 'goals';
export const LAYERS: readonly { id: Layer; label: string; tint: Tint }[] = [
  { id: 'tasks', label: 'Tasks', tint: 'blue' },
  { id: 'health', label: 'Health', tint: 'sage' },
  { id: 'placement', label: 'Placement', tint: 'amber' },
  { id: 'events', label: 'Events', tint: 'rose' },
  { id: 'habits', label: 'Habits', tint: 'stone' },
  { id: 'goals', label: 'Goals', tint: 'clay' },
];
export interface Mark {
  layer: Layer;
  tint: Tint;
  /** Nothing left to do for this kind of thing. */
  settled: boolean;
}

export interface GoalDate {
  id: string;
  goalId: string;
  title: string;
  kind: 'Goal target' | 'Milestone due' | 'Milestone reached' | 'Goal reached';
  done: boolean;
}
const cache = new WeakMap<Tables['goals'], { milestones: Tables['goal_milestones']; map: Map<DateKey, GoalDate[]> }>();
/** Target dates, due dates and the days things were actually reached. */
export function goalDates(t: Tables): Map<DateKey, GoalDate[]> {
  const known = cache.get(t.goals);
  if (known?.milestones === t.goal_milestones) return known.map;
  const map = new Map<DateKey, GoalDate[]>();
  const add = (d: DateKey, g: GoalDate) => map.set(d, [...(map.get(d) ?? []), g]);
  for (const g of rows<'goals'>(t.goals)) {
    if (g.status === 'archived') continue;
    if (g.completedOn) add(g.completedOn, { id: g.id, goalId: g.id, title: g.title, kind: 'Goal reached', done: true });
    else add(g.targetDate, { id: g.id, goalId: g.id, title: g.title, kind: 'Goal target', done: false });
  }
  for (const m of rows<'goal_milestones'>(t.goal_milestones)) {
    if (t.goals[m.goalId]?.status === 'archived') continue;
    if (m.done && m.completedOn) add(m.completedOn, { id: m.id, goalId: m.goalId, title: m.title, kind: 'Milestone reached', done: true });
    else if (m.dueDate) add(m.dueDate, { id: m.id, goalId: m.goalId, title: m.title, kind: 'Milestone due', done: false });
  }
  cache.set(t.goals, { milestones: t.goal_milestones, map });
  return map;
}

export const isHealth = (c: string) => c === 'health' || c === 'exercise';

export function marksOn(diary: Diary, date: DateKey, shown: ReadonlySet<Layer>): Mark[] {
  const day = diary.day(date);
  const out: Mark[] = [];
  const add = (layer: Layer, settled: boolean) => {
    if (shown.has(layer)) out.push({ layer, settled, tint: LAYERS.find((l) => l.id === layer)!.tint });
  };
  const own = day.tasks.filter((t) => t.task.category !== 'placement' && !isHealth(t.task.category));
  if (own.length) add('tasks', own.every((t) => t.done));
  const well = day.tasks.filter((t) => isHealth(t.task.category));
  if (well.length || day.water || day.sleep || day.moves.length || day.mood) add('health', well.every((t) => t.done));
  const prep = day.tasks.filter((t) => t.task.category === 'placement');
  if (prep.length || day.study.length || day.problems.length) add('placement', prep.every((t) => t.done) && day.study.every((s) => s.done));
  if (day.events.length) add('events', day.events.every((e) => e.kind !== 'deadline' || e.done) && date < diary.today);
  if (day.habitsDone) add('habits', day.habitsDone >= day.habitsDue);
  const goals = goalDates(diary.t).get(date);
  if (goals) add('goals', goals.every((g) => g.done));
  return out;
}

/** Everything the day asked for was done, and it asked for something. */
export const allDone = (diary: Diary, date: DateKey) => {
  const d = diary.day(date);
  return date <= diary.today && d.tasks.length + d.habitsDue > 0 && d.tasksDone === d.tasks.length && d.habitsDone >= d.habitsDue;
};
