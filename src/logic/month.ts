/** A month told by its own records. Null always means nothing was recorded, which is not the same as zero. */
import { build, patch, put, rows, write } from '../data/store';
import type { ExerciseLog, Mood, MonthlyReview } from '../data/types';
import { clock, instant } from '../lib/clock';
import { monthDays, monthEnd, monthName, MONTHS, monthStart, stamp, type DateKey, type MonthKey } from '../lib/dates';
import type { Diary } from './diary';
import { streakOf } from './habits';
import { summarise } from './insights';
import { pictures } from './vault';

export interface MonthStats {
  days: number;
  active: number;
  score: number | null;
  tasks: { completed: number; pending: number; skipped: number; planned: number; dailyRate: number; best: { date: DateKey; done: number } | null } | null;
  water: { logged: number; total: number; average: number; met: number | null } | null;
  sleep: { nights: number; average: number } | null;
  exercise: { minutes: number; days: number; km: number | null; kinds: { type: ExerciseLog['type']; minutes: number }[] } | null;
  habits: { rate: number | null; list: { id: string; name: string; color: string; done: number; scheduled: number; rate: number | null }[]; streak: { name: string; run: number; unit: 'day' | 'week' } | null; steady: string | null; attention: string | null } | null;
  placement: { minutes: number; solved: number; topics: string[]; coding: number; projects: string[]; mocks: number } | null;
  focus: { minutes: number; sessions: number; best: { date: DateKey; minutes: number } | null } | null;
  personal: { pages: number; words: number; moods: { mood: Mood; days: number }[]; moments: { date: DateKey; title: string }[]; achievements: { date: DateKey; title: string }[]; photos: string[] };
  /** One line for each day, for the charts. */
  daily: { date: DateKey; done: number; open: number; score: number | null; focus: number; water: number | null }[];
}
export const monthReviewId = (month: MonthKey) => `month:${month}`;
/** The same figures, whatever order a database hands them back in. */
const plain = (v: unknown): unknown => (Array.isArray(v) ? v.map(plain) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => [k, plain(x)])) : v);
export const differs = (a: unknown, b: unknown) => JSON.stringify(plain(a)) !== JSON.stringify(plain(b));
export const statsOf = (r: MonthlyReview) => r.stats as unknown as MonthStats;

export function monthStats(diary: Diary, month: MonthKey): MonthStats {
  const { t, settings: s } = diary;
  const keys = monthDays(month);
  const p = summarise(diary, keys);
  const inside = (d: DateKey | null | undefined) => !!d && d >= keys[0]! && d <= keys.at(-1)!;
  const top = <T,>(list: T[], of: (x: T) => number) => list.reduce<T | null>((a, b) => (of(b) > 0 && (!a || of(b) > of(a)) ? b : a), null);
  const withTasks = p.past.filter((d) => d.tasksPlanned > 0);
  const watered = p.past.filter((d) => d.water > 0);
  // each day against the target it had then
  const aimed = watered.filter((d) => d.waterTarget);
  const moves = p.past.flatMap((d) => d.moves);
  const kinds = [...new Set(moves.map((m) => m.type))].map((type) => ({ type, minutes: moves.filter((m) => m.type === type).reduce((n, m) => n + m.minutes, 0) })).sort((a, b) => b.minutes - a.minutes);
  const runs = p.habits.map(({ habit }) => ({ name: habit.name, ...streakOf({ ...habit, startDate: habit.startDate > keys[0]! ? habit.startDate : keys[0]! }, diary.habitDays(habit.id), p.past.at(-1)?.date ?? keys[0]!, s.weekStart) }));
  const streak = top(runs, (r) => r.best * (r.unit === 'week' ? 7 : 1));
  const last = p.habits.at(-1);
  const sessions = p.past.flatMap((d) => d.study).filter((x) => x.done || x.actual > 0);
  const focus = p.past.flatMap((d) => d.focus);
  const projects = new Set<string>();
  for (const x of p.finished) if (x.task.projectId && t.projects[x.task.projectId]) projects.add(t.projects[x.task.projectId]!.name);
  for (const f of focus) if (f.linkType === 'project' && f.linkId && t.projects[f.linkId]) projects.add(t.projects[f.linkId]!.name);
  for (const x of rows<'projects'>(t.projects)) if (inside(x.completedOn)) projects.add(x.name);
  const topics = rows<'placement_topics'>(t.placement_topics).filter((x) => x.status === 'solid' && inside(x.completedOn)).map((x) => x.name);
  const mocks = rows<'mock_interviews'>(t.mock_interviews).filter((m) => inside(m.date)).length;
  const bestFocus = top(p.past, (d) => d.focusMinutes);
  const bestDay = top(p.past, (d) => d.tasksDone);
  const moments = [
    ...rows<'memories'>(t.memories).filter((m) => inside(m.date) && m.kind !== 'achievement').map((m) => ({ date: m.date, title: m.title || m.text.slice(0, 80) })),
    ...rows<'achievements'>(t.achievements).filter((a) => a.kind === 'memorable' && inside(a.date)).map((a) => ({ date: a.date, title: a.title })),
    ...p.entries.filter((e) => (e.type === 'memory' || e.favorite) && e.title).map((e) => ({ date: e.date, title: e.title })),
  ].filter((m) => m.title).sort((a, b) => (a.date < b.date ? -1 : 1));
  return {
    days: keys.length, active: p.activeDays, score: p.score,
    tasks: p.tasksPlanned
      ? { completed: p.tasksDone, pending: p.tasksPlanned - p.tasksDone - p.skipped.length, skipped: p.skipped.length, planned: p.tasksPlanned, dailyRate: withTasks.reduce((n, d) => n + d.tasksDone / d.tasksPlanned, 0) / withTasks.length, best: bestDay && { date: bestDay.date, done: bestDay.tasksDone } }
      : null,
    water: watered.length ? { logged: watered.length, total: watered.reduce((n, d) => n + d.water, 0), average: p.water.average, met: aimed.length ? aimed.filter((d) => d.water >= d.waterTarget!).length : null } : null,
    sleep: p.sleep.nights.length ? { nights: p.sleep.nights.length, average: Math.round(p.sleep.average) } : null,
    exercise: moves.length ? { minutes: p.moveMinutes, days: p.moveDays, km: moves.some((m) => m.km) ? Math.round(moves.reduce((n, m) => n + (m.km ?? 0), 0) * 10) / 10 : null, kinds } : null,
    habits: p.habits.length
      ? { rate: p.habitsDue ? p.habitsDone / p.habitsDue : null, list: p.habits.map(({ habit, ...c }) => ({ id: habit.id, name: habit.name, color: habit.color, ...c })), streak: streak && { name: streak.name, run: streak.best, unit: streak.unit }, steady: p.habits[0]!.done > 0 ? p.habits[0]!.habit.name : null, attention: p.habits.length > 1 && (last!.rate ?? 1) < 0.6 ? last!.habit.name : null }
      : null,
    placement: p.studyMinutes || p.solved || topics.length || sessions.length || projects.size || mocks ? { minutes: Math.round(p.studyMinutes), solved: p.solved, topics, coding: sessions.filter((x) => x.subject === 'dsa' || x.subject === 'language').length, projects: [...projects], mocks } : null,
    focus: p.focusMinutes >= 1 ? { minutes: Math.round(p.focusMinutes), sessions: focus.filter((f) => f.complete).length, best: bestFocus && { date: bestFocus.date, minutes: Math.round(bestFocus.focusMinutes) } } : null,
    personal: { pages: p.entries.length, words: p.words, moods: p.moods, moments, achievements: p.milestones, photos: pictures(t).filter((x) => inside(x.date)).map((x) => x.id).slice(0, 8) },
    daily: p.days.map((d) => ({ date: d.date, done: d.tasksDone, open: d.tasksPlanned - d.tasksDone, score: d.scored ? (p.scores.get(d.date) ?? null) : null, focus: Math.round(d.focusMinutes), water: d.water || null })),
  };
}

const over = (month: MonthKey) => monthEnd(month) < clock().real;
/** Writes the review of every finished month that has something to tell and no review yet. One already written is never replaced. */
export function writeMonthReviews(diary: Diary): MonthKey[] {
  const made: MonthKey[] = [];
  for (const month of MONTHS) {
    if (!over(month) || diary.t.monthly_reviews[monthReviewId(month)]) continue;
    const stats = monthStats(diary, month);
    if (!stats.active && !stats.tasks) continue;
    put('monthly_reviews', { id: monthReviewId(month), month, stats: stats as unknown as Record<string, unknown>, seen: null });
    made.push(month);
  }
  const newest = made.at(-1);
  if (newest) {
    const { real, time } = clock();
    write([{ table: 'reminder_log', put: [build('reminder_log', { id: monthReviewId(newest), source: 'month', sourceId: newest, title: `Your ${monthName(newest)} is ready to look back on`, body: 'A month of your own records, gathered in one place.', due: stamp(real, time), status: 'due', snoozedUntil: null, priority: 'medium', link: `/review/monthly?date=${monthStart(newest)}` })] }]);
  }
  return made;
}
export function openedMonth(r: MonthlyReview) {
  if (r.seen) return;
  patch('monthly_reviews', r.id, { seen: instant().toISOString() });
  patch('reminder_log', r.id, { status: 'done', snoozedUntil: null });
}
/** Only when asked: takes in records of the month that were added or corrected after the review was written. */
export const refreshMonth = (diary: Diary, r: MonthlyReview) => patch('monthly_reviews', r.id, { stats: monthStats(diary, r.month) as unknown as Record<string, unknown> });

export interface Badge {
  id: string;
  title: string;
  why: string;
  tint: string;
}
/** Earned from the figures, or not shown. */
export function badgesOf(s: MonthStats): Badge[] {
  const out: (Badge | false | null | undefined)[] = [
    s.active === s.days && { id: 'every', title: 'Every single day', why: `Something recorded on all ${s.days} days`, tint: 'amber' },
    s.active < s.days && s.active >= 20 && { id: 'steady', title: 'Steady hand', why: `${s.active} active days`, tint: 'amber' },
    s.habits?.streak && s.habits.streak.unit === 'day' && s.habits.streak.run >= 7 && { id: 'streak', title: `${s.habits.streak.run} days in a row`, why: s.habits.streak.name, tint: 'sage' },
    s.tasks && s.tasks.completed >= 30 && { id: 'tasks', title: `${s.tasks.completed} tasks finished`, why: 'More than one a day', tint: 'clay' },
    !!s.water?.met && s.water.met >= 15 && { id: 'water', title: 'Hydration champion', why: `Target reached on ${s.water.met} days`, tint: 'blue' },
    s.focus && s.focus.minutes >= 600 && { id: 'focus', title: 'Deep worker', why: `${Math.floor(s.focus.minutes / 60)} hours of focus`, tint: 'amber' },
    s.placement && s.placement.solved >= 20 && { id: 'solver', title: 'Problem solver', why: `${s.placement.solved} problems solved`, tint: 'sage' },
    s.exercise && s.exercise.days >= 12 && { id: 'move', title: 'On the move', why: `Active on ${s.exercise.days} days`, tint: 'clay' },
    s.sleep && s.sleep.nights >= 15 && s.sleep.average >= 420 && { id: 'sleep', title: 'Well rested', why: 'Seven hours or more on average', tint: 'stone' },
    s.personal.pages >= 10 && { id: 'pages', title: 'Keeper of days', why: `${s.personal.pages} journal pages`, tint: 'rose' },
    s.personal.achievements.length > 0 && { id: 'flag', title: s.personal.achievements.length === 1 ? 'A flag planted' : `${s.personal.achievements.length} flags planted`, why: 'Milestones reached', tint: 'clay' },
  ];
  return out.filter((b): b is Badge => !!b);
}
