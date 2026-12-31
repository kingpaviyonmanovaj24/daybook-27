/** Totals for any stretch of days, and first drafts of reflections written only from what was recorded. */
import { clockTime, duration, minutesBetween, plainDate, stamp, weekdayName, type DateKey } from '../lib/dates';
import { MOOD, MOODS } from '../data/constants';
import { rows } from '../data/store';
import { habitRate } from './habits';
import { lensValue, scoreDay } from './score';
import type { Day, Diary, TaskOn } from './diary';
import type { Habit, JournalEntry, Mood, SleepLog } from '../data/types';

export interface Period {
  days: Day[];
  /** Days up to today. */
  past: Day[];
  tasksPlanned: number;
  tasksDone: number;
  finished: TaskOn[];
  open: TaskOn[];
  habitsDone: number;
  habitsDue: number;
  habits: { habit: Habit; rate: number | null; done: number; scheduled: number }[];
  focusMinutes: number;
  focusDays: number;
  water: { logged: number; met: number; average: number };
  sleep: { nights: SleepLog[]; average: number; spread: number | null };
  moveMinutes: number;
  moveDays: number;
  studyMinutes: number;
  studyDays: number;
  solved: number;
  moods: { mood: Mood; days: number }[];
  entries: JournalEntry[];
  words: number;
  milestones: { date: DateKey; title: string }[];
  activeDays: number;
  best: { date: DateKey; value: number } | null;
  /** Average activity score over the days that have one. */
  score: number | null;
}

const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);
const avg = (list: number[]) => (list.length ? sum(list) / list.length : 0);

/** How far the middle of each night strays from the usual middle, in minutes. Lower is steadier. */
export function sleepSpread(nights: SleepLog[]): number | null {
  if (nights.length < 3) return null;
  const mids = nights.map((n) => minutesBetween(stamp(n.date, '00:00'), n.bedtime) + n.minutes / 2);
  const m = avg(mids);
  return Math.sqrt(avg(mids.map((x) => (x - m) ** 2)));
}
export const steadiness = (spread: number | null) => (spread === null ? 'Needs three nights' : spread <= 30 ? 'Very steady' : spread <= 60 ? 'Fairly steady' : 'Varies a lot');

export function summarise(diary: Diary, keys: DateKey[]): Period {
  const { settings: s, today } = diary;
  const days = keys.map((d) => diary.day(d));
  const past = days.filter((d) => d.date <= today);
  const tasks = past.flatMap((d) => d.tasks);
  const watered = past.filter((d) => d.water > 0);
  const nights = past.map((d) => d.sleep).filter((x): x is SleepLog => !!x);
  const moods = MOODS.map(({ id }) => ({ mood: id, days: past.filter((d) => d.mood?.mood === id).length })).filter((m) => m.days);
  const scored = past.map((d) => ({ date: d.date, value: lensValue(d, 'productivity', s) })).filter((d): d is { date: DateKey; value: number } => d.value !== null);
  const from = keys[0] ?? today;
  const to = keys.at(-1) ?? today;
  const entries = past.flatMap((d) => d.entries);
  return {
    days, past,
    tasksPlanned: tasks.length,
    tasksDone: tasks.filter((t) => t.done).length,
    finished: tasks.filter((t) => t.done),
    open: tasks.filter((t) => !t.done),
    habitsDone: sum(past.map((d) => d.habitsDone)),
    habitsDue: sum(past.map((d) => (d.date === today ? d.habitsDone : d.habitsDue))),
    habits: rows<'habits'>(diary.t.habits)
      .map((habit) => ({ habit, ...habitRate(habit, diary.habitDays(habit.id), from, to, today, s.habitsCountSkips) }))
      .filter((h) => h.scheduled || h.done)
      .sort((a, b) => (b.rate ?? 0) - (a.rate ?? 0)),
    focusMinutes: sum(past.map((d) => d.focusMinutes)),
    focusDays: past.filter((d) => d.focusMinutes > 0).length,
    water: { logged: watered.length, met: s.waterTarget ? watered.filter((d) => d.water >= s.waterTarget!).length : 0, average: Math.round(avg(watered.map((d) => d.water))) },
    sleep: { nights, average: avg(nights.map((n) => n.minutes)), spread: sleepSpread(nights) },
    moveMinutes: sum(past.map((d) => d.moveMinutes)),
    moveDays: past.filter((d) => d.moveMinutes > 0).length,
    studyMinutes: sum(past.map((d) => d.studyMinutes)),
    studyDays: past.filter((d) => d.studyMinutes > 0 || d.problems.length).length,
    solved: sum(past.map((d) => d.problems.filter((p) => p.status === 'solved').length)),
    moods, entries,
    words: sum(entries.map((e) => e.words)),
    milestones: past.flatMap((d) => d.milestones.map((title) => ({ date: d.date, title }))),
    activeDays: past.filter((d) => d.logged).length,
    best: scored.length ? scored.reduce((a, b) => (b.value > a.value ? b : a)) : null,
    score: scored.length ? Math.round(avg(scored.map((d) => d.value))) : null,
  };
}

/* ---- drafts ------------------------------------------------------------ */

const list = (items: string[], limit = 4) => {
  const shown = items.slice(0, limit);
  const rest = items.length - shown.length;
  const all = rest > 0 ? [...shown, `${rest} more`] : shown;
  return all.length > 1 ? `${all.slice(0, -1).join(', ')} and ${all.at(-1)}` : (all[0] ?? '');
};
const n = (count: number, one: string, many = `${one}s`) => `${count.toLocaleString('en-US')} ${count === 1 ? one : many}`;
const join = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(' ');

export function draftDaily(diary: Diary, date: DateKey): Record<string, string> {
  const day = diary.day(date);
  const s = diary.settings;
  const done = day.tasks.filter((t) => t.done).map((t) => t.task.title);
  const open = day.tasks.filter((t) => !t.done).map((t) => t.task.title);
  const habits = day.habits.filter((h) => h.status === 'done').map((h) => h.habit.name.toLowerCase());
  const topics = [...new Set(day.problems.map((p) => diary.t.placement_topics[p.topicId]?.name).filter(Boolean))] as string[];
  return {
    accomplished: join(
      done.length > 0 && `I finished ${n(done.length, 'task')}: ${list(done)}.`,
      habits.length > 0 && `I kept ${habits.length === 1 ? 'one habit' : `${habits.length} habits`}: ${list(habits)}.`,
      day.milestones.length > 0 && `I reached ${list(day.milestones)}.`,
    ),
    incomplete: open.length ? `${open.length === 1 ? 'One task is' : `${open.length} tasks are`} still open: ${list(open)}.` : day.tasks.length ? 'Nothing. Everything I planned is done.' : '',
    productive: day.scored ? join(`My activity score is ${scoreDay(day, s).value} of 100.`, day.focusMinutes > 0 && `I focused for ${duration(day.focusMinutes)}.`) : '',
    learned: join(topics.length > 0 && `I worked on ${list(topics)}.`, day.studyMinutes > 0 && `I studied for ${duration(day.studyMinutes)}.`),
    health: join(
      day.sleep && `I slept ${duration(day.sleep.minutes)}.`,
      day.water > 0 && `I drank ${day.water.toLocaleString('en-US')} ml of water${s.waterTarget ? ` towards ${s.waterTarget.toLocaleString('en-US')}` : ''}.`,
      day.moveMinutes > 0 && `I moved for ${duration(day.moveMinutes)}.`,
      day.mood && `I felt ${MOOD[day.mood.mood].label.toLowerCase()}.`,
    ),
    improve: open.length ? `Start with ${open[0]}.` : '',
  };
}

export function draftWeekly(p: Period): Record<string, string> {
  const steady = p.habits.filter((h) => (h.rate ?? 0) >= 0.8).map((h) => h.habit.name.toLowerCase());
  const slipping = p.habits.filter((h) => h.rate !== null && h.rate < 0.5).map((h) => h.habit.name.toLowerCase());
  return {
    achievement: join(
      p.milestones.length > 0 && `I reached ${list(p.milestones.map((m) => m.title))}.`,
      p.tasksDone > 0 && `I finished ${p.tasksDone} of ${n(p.tasksPlanned, 'task')}.`,
      steady.length > 0 && `I stayed steady with ${list(steady)}.`,
      p.best && `My strongest day was ${weekdayName(p.best.date)}, at ${p.best.value} of 100.`,
    ),
    challenge: join(p.open.length > 0 && `${n(p.open.length, 'task')} stayed open, among them ${list(p.open.map((t) => t.task.title), 2)}.`, slipping.length > 0 && `${cap(list(slipping))} ${slipping.length === 1 ? 'was' : 'were'} harder to keep.`),
    highlights: p.entries.length ? `I wrote ${n(p.entries.length, 'entry', 'entries')} and ${n(p.words, 'word')}. ${titles(p.entries)}`.trim() : '',
    next: slipping.length ? `Make ${slipping[0]} easier to start.` : '',
  };
}

export function draftMonthly(diary: Diary, p: Period): Record<string, string> {
  const steady = p.habits.filter((h) => (h.rate ?? 0) >= 0.75).map((h) => h.habit.name.toLowerCase());
  const s = diary.settings;
  const top = p.moods.slice().sort((a, b) => b.days - a.days)[0];
  return {
    goals: p.milestones.length ? `This month I reached ${list(p.milestones.map((m) => `${m.title} (${plainDate(m.date)})`), 6)}.` : '',
    habits: p.habitsDue ? join(`I kept ${Math.round((p.habitsDone / p.habitsDue) * 100)}% of the habits I had planned.`, steady.length > 0 && `The steadiest: ${list(steady)}.`) : '',
    health: join(
      p.sleep.nights.length > 0 && `I slept ${duration(p.sleep.average)} a night across ${n(p.sleep.nights.length, 'logged night')}.`,
      p.water.logged > 0 && (s.waterTarget ? `I met my water target on ${p.water.met} of ${n(p.water.logged, 'logged day')}.` : `I averaged ${p.water.average.toLocaleString('en-US')} ml of water on the days I logged it.`),
      p.moveDays > 0 && `I moved on ${n(p.moveDays, 'day')}, ${duration(p.moveMinutes)} in all.`,
    ),
    study: join(p.studyMinutes > 0 && `I studied for ${duration(p.studyMinutes)} over ${n(p.studyDays, 'day')}.`, p.solved > 0 && `I solved ${n(p.solved, 'problem')}.`, p.focusMinutes > 0 && `Focused time came to ${duration(p.focusMinutes)}.`),
    memorable: join(top && `The mood I chose most often was ${MOOD[top.mood].label.toLowerCase()}, on ${n(top.days, 'day')}.`, p.entries.length > 0 && titles(p.entries.filter((e) => e.type === 'memory' || e.type === 'milestone' || e.favorite))),
    next: '',
  };
}
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const titles = (entries: JournalEntry[]) => {
  const named = entries.filter((e) => e.title).map((e) => `\u201c${e.title}\u201d`);
  return named.length ? `I wrote about ${list(named, 3)}.` : '';
};

export const describeNight = (log: SleepLog, fmt: '12h' | '24h') => `${clockTime(log.bedtime.slice(11), fmt)} to ${clockTime(log.wake.slice(11), fmt)}`;
