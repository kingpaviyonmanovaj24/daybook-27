/** Works out what is due between two moments. Pure, so it can be tested without waiting for the clock. */
import { addDays, addMinutes, diffDays, range, stamp, toMinutes, fromMinutes, type DateKey, type Stamp } from '../lib/dates';
import { occursOn } from '../lib/recurrence';
import { rows } from '../data/store';
import { doneInWeek, scheduledOn } from './habits';
import type { Diary } from './diary';
import { dueAt } from './tasks';
import type { Priority, Reminder, ReminderLog, Task } from '../data/types';

export interface Due {
  /** The same moment always gets the same id, so nothing fires twice. */
  id: string;
  source: ReminderLog['source'];
  sourceId: string;
  title: string;
  body: string;
  due: Stamp;
  priority: Priority;
  link: string | null;
}

/** When a task or event with no time of its own should remind. */
export const DAY_TIME = '09:00';

export function reminderTimes(r: Pick<Reminder, 'time' | 'everyMinutes' | 'untilTime'>): string[] {
  if (!r.everyMinutes || !r.untilTime) return [r.time];
  const out: string[] = [];
  for (let m = toMinutes(r.time), end = toMinutes(r.untilTime); m <= end; m += r.everyMinutes) out.push(fromMinutes(m));
  return out.length ? out : [r.time];
}

/** Everything due after `from`, up to and including `to`. */
export function dueBetween(diary: Diary, from: Stamp, to: Stamp): Due[] {
  if (from >= to) return [];
  const out: Due[] = [];
  const add = (d: Omit<Due, 'id'>) => {
    if (d.due > from && d.due <= to) out.push({ ...d, id: `${d.source}:${d.sourceId}:${d.due}` });
  };
  const first = from.slice(0, 10);
  const last = to.slice(0, 10);
  const days = range(first, last);
  const { t, settings: s } = diary;

  for (const r of rows<'reminders'>(t.reminders)) {
    if (!r.active) continue;
    for (const d of days) if (occursOn(r.date, r.repeat, d)) for (const time of reminderTimes(r)) add({ source: 'reminder', sourceId: r.id, title: r.title, body: r.notes, due: stamp(d, time), priority: r.priority, link: null });
  }

  // tasks and events can remind days ahead, so look past the window by the longest lead
  // a task with a time of its own is announced a little before, unless it says otherwise
  const { tasks: soon, overdue } = s.nudges;
  const leadOf = (task: Task) => task.remind ?? (soon.on && task.start ? soon.lead : null);
  const leads = [...rows<'tasks'>(t.tasks).map((x) => leadOf(x) ?? 0), ...rows<'calendar_events'>(t.calendar_events).map((x) => x.remind ?? 0)];
  const ahead = Math.ceil(Math.max(0, ...leads) / 1440);
  for (const d of ahead ? range(first, addDays(last, ahead)) : days) {
    for (const x of diary.tasksOn(d)) {
      if (x.done || x.skipped) continue;
      const before = leadOf(x.task);
      const at = stamp(d, x.task.start ?? DAY_TIME);
      if (before !== null) add({ source: 'task', sourceId: x.key, title: x.task.title, body: lead(before, x.task.start !== null, d, at), due: addMinutes(at, -before), priority: x.task.priority, link: `/today/${d}` });
      if (overdue.on && x.task.start) add({ source: 'overdue', sourceId: x.key, title: x.task.title, body: 'Its time has passed. Finish it, move it, or let it go.', due: addMinutes(dueAt(x), overdue.after), priority: x.task.priority, link: `/today/${d}` });
    }
    for (const e of diary.eventsOn(d)) {
      if (e.remind === null || e.done || (e.endDate && !e.repeat && d !== e.date)) continue;
      const at = stamp(d, e.start ?? DAY_TIME);
      add({ source: 'event', sourceId: `${e.id}:${d}`, title: e.title, body: lead(e.remind, e.start !== null, d, at), due: addMinutes(at, -e.remind), priority: e.kind === 'deadline' ? 'high' : 'medium', link: `/calendar?view=day&date=${d}` });
    }
  }

  for (const d of days) {
    for (const h of rows<'habits'>(t.habits)) {
      if (!h.remindAt || !scheduledOn(h, d)) continue;
      const logs = diary.habitDays(h.id);
      if (logs?.get(d)) continue;
      if (h.frequency.kind === 'weekly' && doneInWeek(logs, d, s.weekStart) >= h.frequency.times) continue;
      add({ source: 'habit', sourceId: `${h.id}:${d}`, title: h.name, body: 'A small step for today.', due: stamp(d, h.remindAt), priority: 'medium', link: '/habits' });
    }
    const n = s.nudges;
    const day = diary.day(d);
    if (n.water.on && !(s.waterTarget && day.water >= s.waterTarget))
      for (const time of reminderTimes({ time: n.water.from, everyMinutes: n.water.every, untilTime: n.water.to }))
        add({ source: 'water', sourceId: 'water', title: 'Drink some water', body: s.waterTarget ? `${day.water.toLocaleString('en-US')} of ${s.waterTarget.toLocaleString('en-US')} ml so far.` : 'A glass now, and another later.', due: stamp(d, time), priority: 'low', link: '/health/water' });
    if (n.bedtime.on) add({ source: 'bedtime', sourceId: 'bedtime', title: 'Time to wind down', body: 'Put the day away gently.', due: stamp(d, n.bedtime.time), priority: 'medium', link: '/health/sleep' });
    if (n.wake.on) add({ source: 'wake', sourceId: 'wake', title: 'Good morning', body: 'Note how you slept, then begin.', due: stamp(d, n.wake.time), priority: 'medium', link: '/health/sleep' });
    if (n.journal.on && !day.entries.some((e) => e.type === 'daily')) add({ source: 'journal', sourceId: 'journal', title: 'Write before you sleep', body: 'A few lines about today are enough.', due: stamp(d, n.journal.time), priority: 'medium', link: '/journal/new' });
    if (n.wrapUp.on) {
      const open = day.tasks.length - day.tasksDone - day.tasksSkipped;
      if (open > 0) add({ source: 'wrapUp', sourceId: 'wrapUp', title: open === 1 ? 'One task left today' : `${open} tasks left today`, body: 'Finish one, move the rest, and get ready for tomorrow.', due: stamp(d, n.wrapUp.time), priority: 'medium', link: '/today' });
    }
  }
  return out.sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : 0));
}

function lead(minutes: number, timed: boolean, day: DateKey, at: Stamp): string {
  if (!minutes) return timed ? 'Starting now.' : 'Planned for today.';
  const away = diffDays(addMinutes(at, -minutes).slice(0, 10), day);
  if (minutes >= 1440) return away === 1 ? 'Tomorrow.' : `In ${away} days.`;
  return minutes % 60 === 0 ? `In ${minutes / 60} ${minutes === 60 ? 'hour' : 'hours'}.` : `In ${minutes} minutes.`;
}

/** The next moment each explicit reminder will ring, for the reminders list. */
export function nextRing(r: Reminder, now: Stamp): Stamp | null {
  if (!r.active) return null;
  const start = now.slice(0, 10) > r.date ? now.slice(0, 10) : r.date;
  for (let i = 0, d = start; i < 400; i++, d = addDays(d, 1)) {
    if (occursOn(r.date, r.repeat, d)) for (const time of reminderTimes(r)) if (stamp(d, time) > now) return stamp(d, time);
    if (!r.repeat && d >= r.date) return null;
  }
  return null;
}
