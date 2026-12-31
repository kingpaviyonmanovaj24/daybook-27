/**
 * The activity score behind Year in Color.
 *
 * Each area of the day can add up to its weight; the score is what was earned out of what was in
 * play, from 0 to 100. Tasks and habits are in play only when something was planned, so an empty
 * list never counts against a day, and writing something down can only ever raise the score.
 */
import type { Day } from './diary';
import type { DateKey } from '../lib/dates';
import type { Settings } from '../data/types';

export type Area = keyof Settings['score']['weights'];
export type Lens = 'productivity' | 'health' | 'habits' | 'focus' | 'placement' | 'mood';
export const AREAS: readonly { id: Area; label: string; how: string }[] = [
  { id: 'tasks', label: 'Tasks', how: 'finished out of planned' },
  { id: 'habits', label: 'Habits', how: 'done out of due' },
  { id: 'focus', label: 'Focus', how: 'focused time against your daily aim' },
  { id: 'health', label: 'Health', how: 'water, sleep, movement and wellness; any two at target fill it' },
  { id: 'placement', label: 'Placement', how: 'study time against your daily aim, plus problems solved' },
  { id: 'journal', label: 'Journal', how: 'something written that day' },
];
export const LENSES: readonly { id: Lens; label: string; explains: string }[] = [
  { id: 'productivity', label: 'Productivity', explains: 'The activity score: every area of the day, weighted the way you set it.' },
  { id: 'health', label: 'Health', explains: 'The average of what you logged: water, sleep and movement, with wellness ticks where they help.' },
  { id: 'habits', label: 'Habits', explains: 'Habits done out of habits due.' },
  { id: 'focus', label: 'Focus time', explains: 'Focused minutes against your daily aim.' },
  { id: 'placement', label: 'Placement', explains: 'Study minutes against your daily aim, with problems solved counting towards it.' },
  { id: 'mood', label: 'Mood', explains: 'The mood you chose for the day. No mood is scored above another.' },
];

const cap = (n: number) => Math.max(0, Math.min(1, n));

const sum = (list: readonly number[]) => list.reduce((a, b) => a + b, 0);

/** What was measured against a target that day, each from 0 to 1, and the share of the wellness list that was ticked. */
function healthParts(day: Day, s: Settings) {
  const measured: number[] = [];
  if (day.water > 0 && day.waterTarget) measured.push(cap(day.water / day.waterTarget));
  if (day.sleep) measured.push(cap(day.sleep.minutes / s.sleepTarget));
  if (day.moveMinutes > 0) measured.push(cap(day.moveMinutes / 30));
  const ticks = s.wellness.length ? cap((day.note?.wellness ?? []).filter((id) => s.wellness.some((w) => w.id === id)).length / s.wellness.length) : 0;
  return { measured, ticks };
}
/** Average of the health signals that were logged, or null when none were. Wellness ticks can lift it, never lower it. */
export function healthValue(day: Day, s: Settings): number | null {
  const { measured, ticks } = healthParts(day, s);
  if (!measured.length) return ticks || (day.water > 0 ? 0.5 : null);
  return Math.max(sum(measured) / measured.length, (sum(measured) + ticks) / (measured.length + 1));
}
/** For the score, any two signals at target fill the area, so that one more line can only add to it. */
function healthShare(day: Day, s: Settings) {
  const { measured, ticks } = healthParts(day, s);
  return cap((sum(measured) + ticks + (day.water > 0 && !day.waterTarget ? 0.5 : 0)) / 2);
}
/** One solved problem counts like fifteen minutes of study. */
export const placementValue = (day: Day, s: Settings) => cap((day.studyMinutes + 15 * day.problems.filter((p) => p.status === 'solved').length) / s.studyTarget);

export interface Part {
  area: Area;
  label: string;
  weight: number;
  value: number;
  /** Counted in the total for this day. */
  inPlay: boolean;
}
export interface Score {
  value: number;
  parts: Part[];
}

export function scoreDay(day: Day, s: Settings): Score {
  const w = s.score.weights;
  const values: Record<Area, [number, boolean]> = {
    tasks: [day.tasksPlanned ? day.tasksDone / day.tasksPlanned : 0, day.tasksPlanned > 0],
    habits: [day.habitsDue ? day.habitsDone / day.habitsDue : 0, day.habitsDue > 0],
    focus: [cap(day.focusMinutes / s.focusTarget), true],
    health: [healthShare(day, s), true],
    placement: [placementValue(day, s), true],
    journal: [day.entries.length ? 1 : 0, true],
  };
  const parts = AREAS.map(({ id, label }) => ({ area: id, label, weight: w[id], value: values[id][0], inPlay: values[id][1] && w[id] > 0 }));
  const total = parts.reduce((n, p) => n + (p.inPlay ? p.weight : 0), 0);
  const earned = parts.reduce((n, p) => n + (p.inPlay ? p.weight * p.value : 0), 0);
  return { value: total ? Math.round((earned / total) * 100) : 0, parts };
}

/** future · rest · quiet (nothing to count) · unmarked (planned, nothing counted) · partial · complete */
export type DayStatus = 'future' | 'rest' | 'quiet' | 'unmarked' | 'partial' | 'complete';
export const STATUS_LABEL: Record<DayStatus, string> = {
  future: 'Still ahead',
  rest: 'Rest day',
  quiet: 'Nothing recorded',
  unmarked: 'Planned, left open',
  partial: 'Partly completed',
  complete: 'Everything done',
};

export function statusOf(day: Day, today: DateKey): DayStatus {
  if (day.date > today) return 'future';
  if (day.note?.rest) return 'rest';
  if (!day.scored) return day.planned && day.date < today ? 'unmarked' : 'quiet';
  const planned = day.tasksPlanned + day.habitsDue;
  return planned > 0 && day.tasksDone === day.tasksPlanned && day.habitsDone === day.habitsDue ? 'complete' : 'partial';
}

/** 0 = nothing recorded, 1 low, 2 moderate, 3 good, 4 highly productive */
export type Level = 0 | 1 | 2 | 3 | 4;
export const levelOf = (value: number, levels: Settings['score']['levels']): Level => (value >= levels[2] ? 4 : value >= levels[1] ? 3 : value >= levels[0] ? 2 : 1);

/** What a dot shows through each lens. `value` is null when that lens has nothing to say about the day. */
export function lensValue(day: Day, lens: Lens, s: Settings): number | null {
  switch (lens) {
    case 'productivity':
      return day.scored ? scoreDay(day, s).value : null;
    case 'health': {
      const v = healthValue(day, s);
      return v === null ? null : Math.round(v * 100);
    }
    case 'habits':
      return day.habits.some((h) => h.status !== 'open') && day.habitsDue ? Math.round((day.habitsDone / day.habitsDue) * 100) : null;
    case 'focus':
      return day.focusMinutes > 0 ? Math.round(cap(day.focusMinutes / s.focusTarget) * 100) : null;
    case 'placement':
      return day.studyMinutes > 0 || day.problems.length ? Math.round(placementValue(day, s) * 100) : null;
    case 'mood':
      return day.mood ? 100 : null;
  }
}
