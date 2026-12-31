/**
 * Reads the diary a day at a time. Every screen that shows a number about a day gets it from here,
 * so Today, the calendar, the year of dots and the reviews can never disagree.
 */
import { useMemo } from 'react';
import { data, rows, settings, useData, useSettings, type Tables } from '../data/store';
import { clock, local, useToday } from '../lib/clock';
import { occursOn } from '../lib/recurrence';
import { addDays, type DateKey } from '../lib/dates';
import { addUp, doneInWeek, groupHabitLogs, habitRate, isFlexible, scheduledOn, type HabitDays } from './habits';
import type {
  Achievement, CalendarEvent, DayNote, ExerciseLog, FocusSession, Goal, Habit, HabitLog, JournalEntry, Milestone, MoodLog, Problem, Settings,
  SleepLog, StopwatchSession, StudySession, Task, TaskOccurrence, WaterLog,
} from '../data/types';

export interface TaskOn {
  /** Unique for this task on this day. */
  key: string;
  task: Task;
  date: DateKey;
  done: boolean;
  completedAt: string | null;
  /** Someone chose to skip it. */
  skipped: boolean;
  repeats: boolean;
}
/** A task that was planned for a day and has since been given another one. */
export interface MovedTask {
  task: Task;
  /** Moved only after the day was over, so the day still counts it as planned. */
  late: boolean;
}
export interface HabitOn {
  habit: Habit;
  status: HabitLog['status'] | 'open';
  flexible: boolean;
  /** Flexible habits: how many times done this week. */
  week: number;
}
export interface Day {
  date: DateKey;
  tasks: TaskOn[];
  tasksDone: number;
  tasksSkipped: number;
  /** Tasks that were planned for the day, including those moved on after it ended. */
  tasksPlanned: number;
  moved: MovedTask[];
  events: CalendarEvent[];
  habits: HabitOn[];
  habitsDue: number;
  habitsDone: number;
  water: number;
  /** The target that applied on this day. Changing it today never rewrites the past. */
  waterTarget: number | null;
  waterLogs: WaterLog[];
  sleep: SleepLog | null;
  moves: ExerciseLog[];
  moveMinutes: number;
  mood: MoodLog | null;
  note: DayNote | null;
  focus: FocusSession[];
  watches: StopwatchSession[];
  focusMinutes: number;
  study: StudySession[];
  studyMinutes: number;
  problems: Problem[];
  entries: JournalEntry[];
  /** Milestones, finished goals and moments marked on this day. */
  milestones: string[];
  /** Something was written down about this day. */
  logged: boolean;
  /** Something that can be counted was recorded. A mood, a thought or a milestone alone never becomes a score. */
  scored: boolean;
  /** Something had been planned for it. */
  planned: boolean;
}

type Dated = { date: DateKey };
const groups = new WeakMap<object, Map<DateKey, unknown[]>>();
function byDate<T extends Dated>(table: Record<string, T>): Map<DateKey, T[]> {
  let map = groups.get(table) as Map<DateKey, T[]> | undefined;
  if (!map) {
    map = new Map();
    for (const row of Object.values(table)) {
      const list = map.get(row.date);
      if (list) list.push(row);
      else map.set(row.date, [row]);
    }
    groups.set(table, map);
  }
  return map;
}
interface Split {
  once: Map<DateKey, Task[]>;
  repeating: Task[];
  moved: Map<DateKey, MovedTask[]>;
}
const splits = new WeakMap<object, Split>();
function splitTasks(table: Record<string, Task>) {
  let split = splits.get(table);
  if (!split) {
    const once: Record<string, Task> = {};
    const repeating: Task[] = [];
    const moved: Split['moved'] = new Map();
    for (const t of Object.values(table)) {
      if (t.repeat) repeating.push(t);
      else once[t.id] = t;
      const seen = new Set([t.date]);
      for (const m of t.moves.toReversed()) {
        if (seen.has(m.date)) continue;
        seen.add(m.date);
        moved.set(m.date, [...(moved.get(m.date) ?? []), { task: t, late: local(m.at).key > m.date }]);
      }
    }
    split = { once: byDate(once), repeating, moved };
    splits.set(table, split);
  }
  return split;
}

const weekly = (h: Habit) => (h.frequency.kind === 'weekly' ? h.frequency.times : 0);
export const occurrenceId = (taskId: string, day: DateKey) => `${taskId}:${day}`;
export const byTime = (a: TaskOn, b: TaskOn) =>
  (a.task.start ?? '99') < (b.task.start ?? '99') ? -1 : (a.task.start ?? '99') > (b.task.start ?? '99') ? 1 : a.task.order - b.task.order || (a.task.createdAt < b.task.createdAt ? -1 : 1);

export class Diary {
  private days = new Map<DateKey, Day>();
  readonly t: Tables;
  readonly settings: Settings;
  readonly today: DateKey;
  constructor(t: Tables, prefs: Settings, today: DateKey) {
    this.t = t;
    this.settings = prefs;
    this.today = today;
  }

  tasksOn(day: DateKey): TaskOn[] {
    const { once, repeating } = splitTasks(this.t.tasks);
    const out: TaskOn[] = (once.get(day) ?? []).map((task) => ({ key: task.id, task, date: day, done: task.done, completedAt: task.completedAt, skipped: !task.done && !!task.skippedAt, repeats: false }));
    for (const task of repeating) {
      if (!occursOn(task.date, task.repeat, day)) continue;
      const occ = this.t.task_occurrences[occurrenceId(task.id, day)] as TaskOccurrence | undefined;
      if (occ?.skipped) continue;
      out.push({ key: occurrenceId(task.id, day), task, date: day, done: occ?.done ?? false, completedAt: occ?.completedAt ?? null, skipped: !occ?.done && !!occ?.skippedAt, repeats: true });
    }
    return out.sort(byTime);
  }

  eventsOn(day: DateKey): CalendarEvent[] {
    return rows<'calendar_events'>(this.t.calendar_events)
      .filter((e) => {
        if (e.except.includes(day)) return false;
        if (e.endDate && !e.repeat) return day >= e.date && day <= e.endDate;
        return occursOn(e.date, e.kind === 'birthday' && !e.repeat ? { freq: 'yearly', interval: 1 } : e.repeat, day);
      })
      .sort((a, b) => ((a.start ?? '') < (b.start ?? '') ? -1 : (a.start ?? '') > (b.start ?? '') ? 1 : a.title.localeCompare(b.title)));
  }

  /** Planned for this day once, and given another day since. */
  movedFrom(day: DateKey): MovedTask[] {
    return splitTasks(this.t.tasks).moved.get(day) ?? [];
  }

  /** Unfinished one-off tasks from earlier days, the latest first. Repeating tasks start afresh, and what was skipped or left in its day's history rests. */
  overdue(): TaskOn[] {
    const out: TaskOn[] = [];
    for (const [day, list] of splitTasks(this.t.tasks).once) {
      if (day >= this.today) continue;
      const kept = this.t.daily_reports[`report:${day}`]?.kept;
      for (const task of list) if (!task.done && !task.skippedAt && !kept?.includes(task.id)) out.push({ key: task.id, task, date: day, done: false, completedAt: null, skipped: false, repeats: false });
    }
    return out.sort((a, b) => (a.date > b.date ? -1 : a.date < b.date ? 1 : byTime(a, b)));
  }

  habitDays(id: string): HabitDays | undefined {
    return groupHabitLogs(this.t.habit_logs).get(id);
  }

  habitsOn(day: DateKey): HabitOn[] {
    const out: HabitOn[] = [];
    for (const habit of rows<'habits'>(this.t.habits)) {
      const days = this.habitDays(habit.id);
      const log = days?.get(day);
      if (!log && !scheduledOn(habit, day)) continue;
      const flexible = isFlexible(habit);
      out.push({ habit, status: log?.status ?? 'open', flexible, week: flexible ? doneInWeek(days, day, this.settings.weekStart) : 0 });
    }
    return out.sort((a, b) => a.habit.order - b.habit.order || (a.habit.createdAt < b.habit.createdAt ? -1 : 1));
  }

  day(date: DateKey): Day {
    const known = this.days.get(date);
    if (known) return known;
    const { t } = this;
    const tasks = this.tasksOn(date);
    const tasksDone = tasks.filter((x) => x.done).length;
    const tasksSkipped = tasks.filter((x) => x.skipped).length;
    const moved = this.movedFrom(date);
    const habits = this.habitsOn(date);
    const habitsDone = habits.filter((h) => h.status === 'done').length;
    // completed out of scheduled. A flexible habit is open to today until its week is full; once a day is over it only counts where it was done
    const habitsDue = habits.filter((h) => {
      if (h.status === 'done') return true;
      if (h.status === 'skipped' && this.settings.skipsAreRest) return false;
      return !h.flexible || (date === this.today && h.week < weekly(h.habit));
    }).length;
    const waterLogs = (byDate(t.water_logs).get(date) ?? []).slice().sort((a, b) => (a.time < b.time ? -1 : 1));
    const water = waterLogs.reduce((n, w) => n + w.ml, 0);
    const sleep = byDate(t.sleep_logs).get(date)?.[0] ?? null;
    const moves = byDate(t.exercise_logs).get(date) ?? [];
    const mood = byDate(t.mood_logs).get(date)?.[0] ?? null;
    const note = byDate(t.day_notes).get(date)?.[0] ?? null;
    const focus = (byDate(t.focus_sessions).get(date) ?? []).filter((f) => f.mode === 'focus');
    const watches = byDate(t.stopwatch_sessions).get(date) ?? [];
    const focusMinutes = focus.reduce((n, f) => n + f.minutes, 0) + watches.reduce((n, w) => n + (w.countsAsFocus ? w.ms / 60_000 : 0), 0);
    const study = byDate(t.placement_study_sessions).get(date) ?? [];
    const studyMinutes = study.reduce((n, s) => n + s.actual, 0) + focus.reduce((n, f) => n + (f.linkType === 'placement' ? f.minutes : 0), 0);
    const problems = byDate(t.placement_problems).get(date) ?? [];
    const entries = (byDate(t.journal_entries).get(date) ?? []).filter((e) => e.words > 0 || e.title);
    const milestones = [
      ...rows<'goal_milestones'>(t.goal_milestones).filter((m: Milestone) => m.done && m.completedOn === date).map((m) => m.title),
      ...rows<'goals'>(t.goals).filter((g: Goal) => g.status === 'completed' && g.completedOn === date).map((g) => g.title),
      ...(byDate(t.achievements).get(date) ?? []).filter((a: Achievement) => a.kind === 'achievement' || a.kind === 'personal').map((a) => a.title),
      ...(note?.milestone ? [note.milestone] : []),
    ];
    const noted = !!note && (note.wellness.length > 0 || !!(note.important || note.mainGoal || note.improve || note.lookForward || note.healthNote || note.milestone));
    const scored =
      tasksDone > 0 || habitsDone > 0 || water > 0 || !!sleep || moves.length > 0 || !!note?.wellness.length || focusMinutes > 0 || studyMinutes > 0 || problems.some((p) => p.status === 'solved') || entries.length > 0;
    const logged = scored || habits.some((h) => h.status !== 'open') || tasksSkipped > 0 || !!mood || noted || problems.length > 0 || milestones.length > 0;
    const day: Day = {
      date, tasks, tasksDone, tasksSkipped, tasksPlanned: tasks.length + moved.filter((m) => m.late).length, moved, events: this.eventsOn(date), habits, habitsDue, habitsDone, water, waterLogs, sleep, moves, waterTarget: t.daily_reports[`report:${date}`]?.waterTarget ?? (t.daily_reports[`report:${date}`] ? null : this.settings.waterTarget),
      moveMinutes: moves.reduce((n, m) => n + m.minutes, 0), mood, note, focus, watches, focusMinutes, study, studyMinutes, problems, entries, milestones, logged, scored,
      planned: tasks.length > 0,
    };
    this.days.set(date, day);
    return day;
  }

  /** Every habit over a stretch of days, counted as one. */
  habitTotals(from: DateKey, to: DateKey) {
    return addUp(rows<'habits'>(this.t.habits).map((h) => habitRate(h, this.habitDays(h.id), from, to, this.today, this.settings)));
  }

  lastWeek(day: DateKey) {
    return Array.from({ length: 7 }, (_, i) => this.day(addDays(day, i - 6)));
  }
}

/** Finds a task again by the key it had on its day. */
export function findTask(diary: Diary, key: string): TaskOn | null {
  const date = diary.t.tasks[key]?.date ?? key.slice(-10);
  return diary.tasksOn(date).find((x) => x.key === key) ?? null;
}

let last: Diary | null = null;
function reader(t: Tables, prefs: Settings, today: DateKey): Diary {
  if (!last || last.t !== t || last.settings !== prefs || last.today !== today) last = new Diary(t, prefs, today);
  return last;
}
/** The current diary, outside React. */
export const readDiary = (): Diary => reader(data(), settings(), clock().today);
export function useDiary(): Diary {
  const t = useData();
  const prefs = useSettings();
  const today = useToday();
  return useMemo(() => reader(t, prefs, today), [t, prefs, today]);
}
