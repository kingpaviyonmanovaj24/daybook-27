import { newId, useData, type Draft, build } from '../data/store';
import { STORES } from '../data/indexeddb';
import { defaultSettings } from '../data/defaults';
import { Diary } from '../logic/diary';
import { blankTask } from '../logic/actions';
import { useClock } from '../lib/clock';
import { stamp } from '../lib/dates';
import type { Goal, Habit, Row, Settings, TableName } from '../data/types';

export function blankDiary(change: Partial<Settings> = {}) {
  useData.setState(Object.fromEntries(STORES.map((s) => [s, {}])) as never, true);
  add('user_settings', { ...defaultSettings(), weekStart: 1, timeFormat: '12h', ...change });
}
export function add<T extends TableName>(table: T, draft: Draft<T>): Row<T> {
  const row = build(table, draft);
  useData.setState((s) => ({ [table]: { ...s[table], [row.id]: row } }) as never);
  return row;
}
export function setToday(day: string, time = '10:00') {
  useClock.setState({ real: day, today: day, time, stamp: stamp(day, time), season: 'during' });
}
export const diaryOn = (today: string) => new Diary(useData.getState(), useData.getState().user_settings.me!, today);
export const task = (date: string, change = {}) => add('tasks', { ...blankTask(date), title: 'Task', order: 0, ...change });
export const goal = (change: Partial<Goal> = {}) =>
  add('goals', { title: 'Goal', description: '', area: 'career', horizon: 'yearly', startDate: '2027-01-01', targetDate: '2027-12-31', priority: 'medium', status: 'active', completedOn: null, notes: '', habitIds: [], cover: 'ridge', coverId: null, order: 0, ...change });
export const milestone = (goalId: string, change = {}) => add('goal_milestones', { goalId, title: 'Milestone', dueDate: null, done: false, completedOn: null, steps: [], order: 0, ...change });
export const habit = (change: Partial<Habit> = {}) =>
  add('habits', { name: 'Read', icon: 'BookOpen', color: 'sage', frequency: { kind: 'daily' }, startDate: '2027-01-01', targetDays: null, remindAt: null, pauses: [], archivedOn: null, notes: '', order: 0, ...change });
export const mark = (habitId: string, date: string, status: 'done' | 'skipped' = 'done') => add('habit_logs', { id: `${habitId}:${date}`, habitId, date, status });
export const steps = (...done: boolean[]) => done.map((d) => ({ id: newId(), text: 'Step', done: d }));
