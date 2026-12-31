import { build, data, put, rows, write } from '../data/store';
import type { Goal, Habit, MonthlyPlan } from '../data/types';
import { addMonths, dayNumber, daysInMonth, monthEnd, monthName, monthOf, MONTHS, monthStart, plainDate, type DateKey, type MonthKey } from '../lib/dates';
import type { Diary } from './diary';
import type { Period } from './insights';

export const planId = (month: MonthKey) => `plan:${month}`;
export const blankPlan = (month: MonthKey) => ({
  id: planId(month), month, theme: '', intention: '', priorities: ['', '', ''], achievements: '', challenges: '', lessons: '', keepHabits: [] as string[], dropHabits: [] as string[], dates: '', habitTarget: '', learningTarget: '', healthTarget: '', placementTarget: '', personal: '', opened: false,
});
/** Changes one month's plan, starting it if this is the first word. Always from what is stored now, so two fields saved at once both stay. */
export function plan(month: MonthKey, change: Partial<MonthlyPlan>): MonthlyPlan {
  return put('monthly_plans', { ...(data().monthly_plans[planId(month)] ?? blankPlan(month)), ...change });
}
/** The month to prepare on a given day: this one, or the next in its last three days. */
export function monthToPlan(today: DateKey): MonthKey {
  const now = monthOf(today);
  const next = addMonths(now, 1);
  return daysInMonth(now) - dayNumber(today) < 3 && MONTHS.includes(next) ? next : now;
}
/** A month that is about to turn, or has just turned, and has no plan yet. */
export function monthWaiting(diary: Diary): MonthKey | null {
  const month = monthToPlan(diary.today);
  const near = month !== monthOf(diary.today) || dayNumber(diary.today) <= 5;
  return near && !isPlanned(diary.t.monthly_plans[planId(month)]) ? month : null;
}
export const isPlanned = (p: MonthlyPlan | undefined) => !!p && !!(p.theme || p.intention || p.priorities.some(Boolean));

/** Monthly goals that belong to a month by their target date. */
export const goalsOfMonth = (diary: Diary, month: MonthKey) => rows<'goals'>(diary.t.goals).filter((g) => g.horizon === 'monthly' && monthOf(g.targetDate) === month && g.status !== 'archived').sort((a, b) => a.order - b.order);

export function addMonthlyGoal(month: MonthKey, title: string): Goal {
  return put('goals', { title, description: '', area: 'personal', horizon: 'monthly', startDate: monthStart(month), targetDate: monthEnd(month), priority: 'medium', status: 'active', completedOn: null, notes: '', habitIds: [], cover: 'dawn', coverId: null, order: Date.now() });
}
/** Gives an unfinished goal another month. It keeps its milestones, notes and history. */
export const carryGoal = (goal: Goal, month: MonthKey) => put('goals', { ...goal, targetDate: monthEnd(month) });

/** Habits marked to let go stop on the first day of the month. Every record of them stays. */
export function letGo(habits: Habit[], month: MonthKey): () => void {
  write([{ table: 'habits', put: habits.map((h) => build('habits', { ...h, archivedOn: monthStart(month) })) }]);
  return () => write([{ table: 'habits', put: habits }]);
}

const list = (items: string[], most = 5) => {
  const shown = items.slice(0, most);
  if (items.length > most) shown.push(`${items.length - most} more`);
  return shown.length > 1 ? `${shown.slice(0, -1).join(', ')} and ${shown.at(-1)}` : (shown[0] ?? '');
};
const count = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
/** First words about the month behind, made only of what was recorded in it. */
export function draftReset(p: Period, month: MonthKey): { achievements: string; challenges: string } {
  const steady = p.habits.filter((h) => (h.rate ?? 0) >= 0.75).map((h) => h.habit.name.toLowerCase());
  const slipped = p.habits.filter((h) => h.rate !== null && h.rate < 0.5).map((h) => h.habit.name.toLowerCase());
  const achievements = [
    p.milestones.length > 0 && `I reached ${list(p.milestones.map((m) => `${m.title} (${plainDate(m.date)})`))}.`,
    p.tasksDone > 0 && `I finished ${count(p.tasksDone, 'task')} in ${monthName(month)}.`,
    p.solved > 0 && `I solved ${count(p.solved, 'problem')}.`,
    steady.length > 0 && `I stayed steady with ${list(steady)}.`,
  ].filter(Boolean);
  const challenges = [p.open.length > 0 && `${count(p.open.length, 'task')} stayed open, among them ${list(p.open.map((t) => t.task.title), 3)}.`, slipped.length > 0 && `${list(slipped).replace(/^./, (c) => c.toUpperCase())} ${slipped.length === 1 ? 'was' : 'were'} hard to keep.`].filter(Boolean);
  return { achievements: achievements.join(' '), challenges: challenges.join(' ') };
}
