/** The day written down by itself, from what was recorded and nothing else. */
import { build, data, patch, rows, settings, write } from '../data/store';
import { DAY_ENDS, lineOn } from '../data/cheers';
import { EXERCISE, SUBJECT } from '../data/constants';
import type { DailyReport } from '../data/types';
import { clock, instant } from '../lib/clock';
import { addDays, duration, FIRST_DAY, LAST_DAY, range, stamp, type DateKey, type Stamp } from '../lib/dates';
import { occursOn } from '../lib/recurrence';
import { moveTasks } from './actions';
import type { Day, Diary, MovedTask, TaskOn } from './diary';
import { studyName } from './placement';
import { taskStatus, type TaskStatus } from './tasks';

export const reportId = (date: DateKey) => `report:${date}`;
const ended = (date: DateKey): Stamp => stamp(addDays(date, 1), '00:00');
/** The last day that is completely over, or null before the year has had one. */
export function lastDayOver(real = clock().real): DateKey | null {
  const day = addDays(real, -1);
  return day < FIRST_DAY ? null : day > LAST_DAY ? LAST_DAY : day;
}
const worthTelling = (d: Day) => d.logged || d.planned || d.moved.length > 0;

/**
 * Writes the report of every finished day that has none yet. The date is the record's name, so however often
 * this runs, and on however many devices, each day has one report, and one already written is left alone.
 */
export function writeReports(diary: Diary, until = lastDayOver()): number {
  if (!until) return 0;
  const fresh: DailyReport[] = [];
  for (const date of range(FIRST_DAY, until)) {
    if (diary.t.daily_reports[reportId(date)]) continue;
    const day = diary.day(date);
    if (!worthTelling(day)) continue;
    const line = (x: Pick<TaskOn, 'key' | 'task'>, status: DailyReport['tasks'][number]['status'], start = x.task.start) => ({ key: x.key, taskId: x.task.id, title: x.task.title, start, status });
    fresh.push(
      build('daily_reports', {
        id: reportId(date), date, waterTarget: settings().waterTarget, kept: [], seen: null,
        tasks: [
          ...day.tasks.map((x) => line(x, x.done ? 'completed' : x.skipped ? 'skipped' : 'overdue')),
          ...day.moved.filter((m) => m.late).map((m) => line({ key: m.task.id, task: m.task }, 'overdue', m.task.moves.findLast((v) => v.date === date)?.start ?? null)),
        ],
      }),
    );
  }
  write([{ table: 'daily_reports', put: fresh }]);
  return fresh.length;
}

export interface Told {
  date: DateKey;
  /** The day is still going, so this is only how it stands. */
  running: boolean;
  day: Day;
  by: Record<TaskStatus, TaskOn[]>;
  moved: MovedTask[];
  /** On the report but no longer in the diary. */
  gone: DailyReport['tasks'];
  waterTarget: number | null;
  habits: string[];
  /** Everything finished besides tasks and habits, in words. */
  deeds: { id: string; kind: 'milestone' | 'study' | 'focus' | 'move' | 'journal' | 'water' | 'sleep'; text: string }[];
  closing: string;
}
/** Reads a day's report. Statuses corrected later show corrected; tasks moved or deleted since are still told. */
export function tellDay(diary: Diary, date: DateKey): Told {
  const day = diary.day(date);
  const report = diary.t.daily_reports[reportId(date)];
  const running = !report && date >= diary.today;
  const now = running ? clock().stamp : ended(date);
  const by: Told['by'] = { completed: [], pending: [], skipped: [], overdue: [] };
  for (const x of day.tasks) by[taskStatus(x, now)].push(x);
  const here = new Set([...day.tasks.map((x) => x.key), ...day.tasks.map((x) => x.task.id), ...day.moved.map((m) => m.task.id)]);
  const gone = (report?.tasks ?? []).filter((x) => !here.has(x.key) && !diary.t.tasks[x.taskId]);
  const { waterTarget } = day;
  const solved = day.problems.filter((p) => p.status === 'solved').length;
  const n = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;
  const deeds: Told['deeds'] = [
    ...day.milestones.map((text, i) => ({ id: `m${i}`, kind: 'milestone' as const, text: `Reached: ${text}` })),
    ...day.study.filter((s) => s.done).map((s) => ({ id: s.id, kind: 'study' as const, text: `${studyName(s)}${s.title ? ` (${SUBJECT[s.subject].label})` : ''}, ${duration(s.actual || s.planned)} of study` })),
    ...(solved ? [{ id: 'solved', kind: 'study' as const, text: `Solved ${n(solved, 'problem')}` }] : []),
    ...(day.focusMinutes >= 1 ? [{ id: 'focus', kind: 'focus' as const, text: `Focused for ${duration(day.focusMinutes)}` }] : []),
    ...day.moves.map((m) => ({ id: m.id, kind: 'move' as const, text: `${EXERCISE[m.type].label} for ${duration(m.minutes)}` })),
    ...(day.entries.length ? [{ id: 'journal', kind: 'journal' as const, text: `Wrote ${n(day.entries.length, 'journal page')}` }] : []),
    ...(waterTarget && day.water >= waterTarget ? [{ id: 'water', kind: 'water' as const, text: `Reached the water target of ${waterTarget.toLocaleString('en-US')} ml` }] : []),
  ];
  const planned = day.tasksPlanned + day.habitsDue;
  const share = planned ? (day.tasksDone + day.habitsDone) / planned : day.scored ? 1 : 0;
  const ends = share >= 0.8 ? DAY_ENDS.full : share >= 0.34 || deeds.length > 1 ? DAY_ENDS.some : DAY_ENDS.low;
  return { date, running, day, by, moved: day.moved, gone, waterTarget, habits: day.habits.filter((h) => h.status === 'done').map((h) => h.habit.name), deeds, closing: lineOn(ends, date) };
}

/* ---- the morning after ---------------------------------------------------- */

/** The newest report, while nobody has answered it yet. */
export function unreadReport(diary: Diary): DailyReport | null {
  const newest = rows<'daily_reports'>(diary.t.daily_reports).reduce<DailyReport | null>((a, b) => (!a || b.date > a.date ? b : a), null);
  return newest && !newest.seen && newest.date < clock().real ? newest : null;
}
/** What could still be brought along. A repeating task that comes again today is already there, so it is never offered twice. */
export function leftovers(diary: Diary, date: DateKey): TaskOn[] {
  const kept = diary.t.daily_reports[reportId(date)]?.kept ?? [];
  return diary.day(date).tasks.filter((x) => !x.done && !x.skipped && !kept.includes(x.key) && !(x.repeats && occursOn(x.task.date, x.task.repeat, diary.today)));
}
const now = () => instant().toISOString();
export const markSeen = (date: DateKey) => void patch('daily_reports', reportId(date), { seen: now() });
/** Brings unfinished tasks to today, once, and remembers where they came from. */
export function bringAlong(items: TaskOn[], date: DateKey, to: DateKey): () => void {
  const back = moveTasks(items, to);
  markSeen(date);
  return back;
}
/** Leaves them where they were. They stay in that day's history and stop asking. */
export function leaveBehind(items: TaskOn[], date: DateKey) {
  const r = data().daily_reports[reportId(date)];
  if (r) patch('daily_reports', r.id, { kept: [...new Set([...r.kept, ...items.map((x) => x.key)])], seen: now() });
}
