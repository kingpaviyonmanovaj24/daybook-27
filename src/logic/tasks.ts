/** The four states a task can be in, worked out from what was recorded and what time it is. */
import { addDays, stamp, type Stamp } from '../lib/dates';
import type { TaskOn } from './diary';

export type TaskStatus = 'completed' | 'pending' | 'skipped' | 'overdue';
export const TASK_STATUS: Record<TaskStatus, string> = { completed: 'Completed', pending: 'Pending', skipped: 'Skipped', overdue: 'Overdue' };

/** The moment a task is due: its end, or its start, or else the end of its day. */
export function dueAt({ task, date }: Pick<TaskOn, 'task' | 'date'>): Stamp {
  if (!task.start) return stamp(addDays(date, 1), '00:00');
  return stamp(date, task.end && task.end > task.start ? task.end : task.start);
}
/** A task is only ever skipped because someone chose to skip it. One left alone becomes overdue. */
export function taskStatus(item: TaskOn, now: Stamp): TaskStatus {
  if (item.done) return 'completed';
  if (item.skipped) return 'skipped';
  const due = dueAt(item);
  return item.task.start ? (due < now ? 'overdue' : 'pending') : due <= now ? 'overdue' : 'pending';
}
export function countStatuses(items: readonly TaskOn[], now: Stamp): Record<TaskStatus, number> {
  const out = { completed: 0, pending: 0, skipped: 0, overdue: 0 };
  for (const x of items) out[taskStatus(x, now)]++;
  return out;
}
