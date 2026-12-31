/** What people do in the diary, expressed once so every screen does it the same way. */
import { build, data, discardFiles, patch, put, rows, settings, write, type Draft } from '../data/store';
import type { Write } from '../data/adapter';
import { clock, instant } from '../lib/clock';
import { addDays, FIRST_DAY, type DateKey } from '../lib/dates';
import { habitLogId, pausedOn } from './habits';
import { occurrenceId, readDiary, type TaskOn } from './diary';
import type { DayNote, FocusSession, Goal, Habit, HabitLog, Milestone, Mood, Row, Step, StudySession, TableName, Task, Topic } from '../data/types';

const now = () => instant().toISOString();
const undoOf = (before: Write[]) => () => write(before);

/* ---- tasks ------------------------------------------------------------ */

export function setTaskDone(item: TaskOn, done: boolean) {
  const at = done ? now() : null;
  if (!item.repeats) return void patch('tasks', item.task.id, { done, completedAt: at });
  put('task_occurrences', { id: occurrenceId(item.task.id, item.date), taskId: item.task.id, date: item.date, done, completedAt: at, skipped: false });
}

const occurrencesOf = (taskId: string) => rows<'task_occurrences'>(data().task_occurrences).filter((o) => o.taskId === taskId);

/** `day` removes one day of a repeating task, `after` ends it there, `all` removes it entirely. */
export function deleteTask(item: TaskOn, scope: 'day' | 'after' | 'all' = 'all'): () => void {
  const { task, date } = item;
  const occ = occurrencesOf(task.id);
  if (item.repeats && scope === 'day') {
    const id = occurrenceId(task.id, date);
    const before = data().task_occurrences[id];
    put('task_occurrences', { id, taskId: task.id, date, done: false, completedAt: null, skipped: true });
    return undoOf([before ? { table: 'task_occurrences', put: [before] } : { table: 'task_occurrences', remove: [id] }]);
  }
  if (item.repeats && scope === 'after' && date > task.date) {
    patch('tasks', task.id, { repeat: { ...task.repeat!, until: addDays(date, -1) } });
    return undoOf([{ table: 'tasks', put: [task] }]);
  }
  write([{ table: 'tasks', remove: [task.id] }, { table: 'task_occurrences', remove: occ.map((o) => o.id) }]);
  return undoOf([{ table: 'tasks', put: [task] }, { table: 'task_occurrences', put: occ }]);
}

/** Moves a task to another day. One day of a repeating task becomes a task of its own. */
export function moveTask(item: TaskOn, to: DateKey): () => void {
  const { task, date } = item;
  if (!item.repeats) {
    patch('tasks', task.id, { date: to });
    return undoOf([{ table: 'tasks', put: [task] }]);
  }
  const id = occurrenceId(task.id, date);
  const before = data().task_occurrences[id];
  const copy = build('tasks', { ...task, id: undefined, date: to, repeat: null, done: false, completedAt: null });
  write([
    { table: 'tasks', put: [copy] },
    { table: 'task_occurrences', put: [build('task_occurrences', { id, taskId: task.id, date, done: false, completedAt: null, skipped: true })] },
  ]);
  return undoOf([{ table: 'tasks', remove: [copy.id] }, before ? { table: 'task_occurrences', put: [before] } : { table: 'task_occurrences', remove: [id] }]);
}

/** A backlog of one-off tasks, moved or deleted as one change with one way back. */
export function moveTasks(items: readonly TaskOn[], to: DateKey): () => void {
  const before = items.map((x) => x.task);
  write([{ table: 'tasks', put: before.map((t) => build('tasks', { ...t, date: to })) }]);
  return undoOf([{ table: 'tasks', put: before }]);
}
export function deleteTasks(items: readonly TaskOn[]): () => void {
  const before = items.map((x) => x.task);
  write([{ table: 'tasks', remove: before.map((t) => t.id) }]);
  return undoOf([{ table: 'tasks', put: before }]);
}

export const blankTask = (date: DateKey, change: Partial<Task> = {}): Draft<'tasks'> => ({
  title: '', description: '', notes: '', category: 'personal', priority: 'medium', date, start: null, end: null, done: false, completedAt: null,
  repeat: null, remind: null, goalId: null, milestoneId: null, projectId: null, order: Date.now(), ...change,
});

/* ---- habits ------------------------------------------------------------ */

export function setHabit(habitId: string, day: DateKey, status: HabitLog['status'] | 'open') {
  const id = habitLogId(habitId, day);
  if (status === 'open') write([{ table: 'habit_logs', remove: [id] }]);
  else put('habit_logs', { id, habitId, date: day, status });
}
export function pauseHabit(h: Habit) {
  const { today } = clock();
  if (pausedOn(h, today)) {
    // resuming on the day it was paused leaves no trace of the pause
    patch('habits', h.id, { pauses: h.pauses.map((p) => (p.to === null ? { ...p, to: addDays(today, -1) } : p)).filter((p) => !p.to || p.to >= p.from) });
  } else patch('habits', h.id, { pauses: [...h.pauses, { from: today, to: null }] });
}
export function deleteHabit(h: Habit): () => void {
  const logs = rows<'habit_logs'>(data().habit_logs).filter((l) => l.habitId === h.id);
  const goals = rows<'goals'>(data().goals).filter((g) => g.habitIds.includes(h.id));
  write([
    { table: 'habits', remove: [h.id] },
    { table: 'habit_logs', remove: logs.map((l) => l.id) },
    { table: 'goals', put: goals.map((g) => ({ ...g, habitIds: g.habitIds.filter((id) => id !== h.id) })) },
  ]);
  return undoOf([{ table: 'habits', put: [h] }, { table: 'habit_logs', put: logs }, { table: 'goals', put: goals }]);
}

/* ---- health ------------------------------------------------------------ */

export function addWater(ml: number, date: DateKey): Row<'water_logs'> {
  return put('water_logs', { date, time: clock().time, ml: Math.round(ml) });
}
export const setMood = (date: DateKey, mood: Mood, note?: string) =>
  put('mood_logs', { id: `mood:${date}`, date, mood, note: note ?? data().mood_logs[`mood:${date}`]?.note ?? '' });
export const clearMood = (date: DateKey) => write([{ table: 'mood_logs', remove: [`mood:${date}`] }]);

const blankDay = (date: DateKey): Draft<'day_notes'> => ({ id: `day:${date}`, date, important: '', mainGoal: '', improve: '', lookForward: '', wellness: [], healthNote: '', rest: false, milestone: '' });
/** One page per day; saving always lands on the same one. */
export function saveDay(date: DateKey, change: Partial<DayNote>) {
  put('day_notes', { ...blankDay(date), ...data().day_notes[`day:${date}`], ...change, id: `day:${date}`, date });
}
export function toggleWellness(date: DateKey, id: string) {
  const list = data().day_notes[`day:${date}`]?.wellness ?? [];
  saveDay(date, { wellness: list.includes(id) ? list.filter((x) => x !== id) : [...list, id] });
}

/* ---- goals ------------------------------------------------------------- */

export function setMilestone(m: Milestone, done: boolean) {
  patch('goal_milestones', m.id, { done, completedOn: done ? clock().today : null });
}
/** Ticking the last step finishes the milestone; reopening a step reopens it. */
export function setStep(m: Milestone, stepId: string, done: boolean): { finished: boolean } {
  const steps = m.steps.map((s) => (s.id === stepId ? { ...s, done } : s));
  const all = steps.every((s) => s.done);
  const finished = all && !m.done;
  patch('goal_milestones', m.id, { steps, ...(finished ? { done: true, completedOn: clock().today } : !all && m.done ? { done: false, completedOn: null } : {}) });
  return { finished };
}
export function setGoalStatus(goal: Goal, status: Goal['status']) {
  patch('goals', goal.id, { status, completedOn: status === 'completed' ? (goal.completedOn ?? clock().today) : null });
}
/** Removes the goal and its milestones. Tasks and vision cards stay, no longer linked. */
export function deleteGoal(goal: Goal): () => void {
  const t = data();
  const milestones = rows<'goal_milestones'>(t.goal_milestones).filter((m) => m.goalId === goal.id);
  const tasks = rows<'tasks'>(t.tasks).filter((x) => x.goalId === goal.id);
  const cards = rows<'vision_board_items'>(t.vision_board_items).filter((v) => v.goalId === goal.id);
  write([
    { table: 'goals', remove: [goal.id] },
    { table: 'goal_milestones', remove: milestones.map((m) => m.id) },
    { table: 'tasks', put: tasks.map((x) => ({ ...x, goalId: null, milestoneId: null })) },
    { table: 'vision_board_items', put: cards.map((v) => ({ ...v, goalId: null })) },
  ]);
  return undoOf([{ table: 'goals', put: [goal] }, { table: 'goal_milestones', put: milestones }, { table: 'tasks', put: tasks }, { table: 'vision_board_items', put: cards }]);
}

/* ---- focus and study --------------------------------------------------- */

/** Saves a finished session, and credits the planned study session it was started from. */
export function logFocus(session: Draft<'focus_sessions'>): FocusSession {
  const row = build('focus_sessions', session);
  const writes: Write[] = [{ table: 'focus_sessions', put: [row] }];
  const study = row.mode === 'focus' && row.linkType === 'study' && row.linkId ? data().placement_study_sessions[row.linkId] : undefined;
  if (study) {
    const actual = Math.min(1440, Math.round(study.actual + row.minutes));
    writes.push({ table: 'placement_study_sessions', put: [{ ...study, actual, done: study.done || actual >= study.planned, updatedAt: now() }] });
  }
  write(writes);
  return row;
}
export const setTopicStep = (t: Topic, id: string, done: boolean) =>
  patch('placement_topics', t.id, { checklist: t.checklist.map((c: Step) => (c.id === id ? { ...c, done } : c)), status: t.status === 'new' && done ? 'learning' : t.status });

/* ---- journal ------------------------------------------------------------ */

/** Photo ids used inside an entry, read from its saved text. */
export const mediaIn = (html: string) => [...html.matchAll(/data-media="([^"]+)"/g)].map((m) => m[1]!);

/** Photos nothing refers to any more, oldest first. */
export function orphanedMedia(): string[] {
  const t = data();
  const used = new Set<string>();
  for (const e of Object.values(t.journal_entries)) {
    if (e.coverId) used.add(e.coverId);
    for (const id of mediaIn(e.html)) used.add(id);
  }
  for (const m of Object.values(t.memories)) if (m.mediaId) used.add(m.mediaId);
  for (const v of Object.values(t.vision_board_items)) if (v.mediaId) used.add(v.mediaId);
  for (const g of Object.values(t.goals)) if (g.coverId) used.add(g.coverId);
  const avatar = settings().avatarId;
  if (avatar) used.add(avatar);
  return Object.keys(t.journal_media).filter((id) => !used.has(id));
}
/** Run at start-up, when nothing is waiting to be undone. */
export const sweepMedia = () => discardFiles(orphanedMedia());

/* ---- the eve of the year ------------------------------------------------ */

const LOGS: TableName[] = ['water_logs', 'sleep_logs', 'exercise_logs', 'mood_logs', 'habit_logs', 'focus_sessions', 'stopwatch_sessions', 'placement_problems', 'placement_study_sessions'];

/** Things logged on January 1 before the year had begun: the diary being tried out. */
export function rehearsal(): Write[] {
  const start = new Date(+FIRST_DAY.slice(0, 4), 0, 1).toISOString();
  const early = (r: { createdAt: string }) => r.createdAt < start;
  const t = data();
  const writes: Write[] = LOGS.map((table) => ({
    table,
    remove: (Object.values(t[table]) as { id: string; createdAt: string; date: DateKey; actual?: number }[]).filter((r) => early(r) && r.date === FIRST_DAY && (table !== 'placement_study_sessions' || !!r.actual)).map((r) => r.id),
  }));
  writes.push({ table: 'tasks', put: Object.values(t.tasks).filter((x) => x.done && x.completedAt! < start).map((x) => ({ ...x, done: false, completedAt: null })) });
  writes.push({ table: 'task_occurrences', remove: Object.values(t.task_occurrences).filter((o) => o.done && o.completedAt! < start).map((o) => o.id) });
  const page = t.day_notes[`day:${FIRST_DAY}`];
  if (page && early(page) && page.wellness.length) writes.push({ table: 'day_notes', put: [{ ...page, wellness: [] }] });
  return writes.filter((w) => w.put?.length || w.remove?.length);
}
export const clearRehearsal = () => write(rehearsal());

/** Everything on one day, for the day's summary card. */
export const dayFor = (date: DateKey) => readDiary().day(date);

/** A finished study session counts the time it was planned for, unless the timer measured more. */
export const finishStudy = (s: StudySession, done: boolean) => patch('placement_study_sessions', s.id, { done, actual: done ? Math.max(s.actual, s.planned) : s.actual === s.planned ? 0 : s.actual });
