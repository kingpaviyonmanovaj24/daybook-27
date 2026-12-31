/** Rings what is due while DAYBOOK is open, and quietly lists what came due while it was closed. */
import { CalendarClock, Check, Clock, SkipForward } from 'lucide-react';
import { chime, notify } from '../../lib/alerts';
import { clock, onTick } from '../../lib/clock';
import { isLeader } from '../../lib/leader';
import { addMinutes, clockTime, minutesBetween, type Stamp } from '../../lib/dates';
import { build, data, patch, rows, settings, write } from '../../data/store';
import { setTaskDone, setTaskSkipped } from '../../logic/actions';
import { findTask, readDiary, type TaskOn } from '../../logic/diary';
import { dueBetween } from '../../logic/reminders';
import type { ReminderLog } from '../../data/types';
import { openReschedule } from '../today/Reschedule';
import { dropToast, toast, toastUndo } from '../../ui/toast';

const KEY = 'daybook:last-check';
/** Older than this when noticed counts as missed rather than due now. */
const FRESH = 10;

let last: Stamp = '';

export const isAboutTask = (l: Pick<ReminderLog, 'source'>) => l.source === 'task' || l.source === 'overdue';
/** The task a reminder speaks about, if it is still open. */
export function taskOf(l: Pick<ReminderLog, 'source' | 'sourceId'>): TaskOn | null {
  const item = isAboutTask(l) ? findTask(readDiary(), l.sourceId) : null;
  return item && !item.done && !item.skipped ? item : null;
}
export const skipAndSay = (item: TaskOn) => toastUndo('Skipped, and that is fine', setTaskSkipped(item, true));

function ring(log: ReminderLog) {
  const item = taskOf(log);
  if (item) return askAbout(log, item);
  toast(log.title, { detail: log.body, life: 9000, action: { label: 'Done', run: () => finishReminder(log.id) } });
  chime('nudge');
  void notify(log.title, log.body, log.id);
}

/** A question about one task, answered on the spot. It never insists: left alone, it waits in the notifications. */
function askAbout(log: ReminderLog, item: TaskOn) {
  const late = log.source === 'overdue';
  const at = item.task.start ? clockTime(item.task.start, settings().timeFormat) : null;
  const title = late ? 'Hey! You still have a task waiting. 😊' : item.task.title;
  const detail = late ? `${item.task.title}${at ? `, planned for ${at}` : ''}` : [at && `Planned for ${at}.`, log.body].filter(Boolean).join(' ');
  toast(title, {
    kind: 'ask', slot: 'task', detail, life: 30_000,
    answers: [
      { label: 'Mark completed', icon: Check, main: true, run: () => setTaskDone(item, true) },
      { label: late ? 'Remind me later' : 'Snooze', icon: Clock, run: () => later(log.id, late ? 60 : 10) },
      ...(late ? [{ label: 'Reschedule', icon: CalendarClock, run: () => openReschedule(item) }] : []),
      { label: 'Skip', icon: SkipForward, run: () => skipAndSay(item) },
    ],
  });
  chime('nudge');
  void notify(title, detail, log.id);
}
function later(id: string, minutes: number) {
  snoozeReminder(id, minutes);
  toast(`I will ask again in ${minutes === 60 ? 'an hour' : `${minutes} minutes`}`, { slot: 'task' });
}

function check() {
  if (!isLeader()) return;
  const now = clock().stamp;
  if (!last) {
    try {
      last = localStorage.getItem(KEY) ?? '';
    } catch {
      last = '';
    }
    // first time here, or away for long: look back one day at most
    const floor = addMinutes(now, -1440);
    if (!last || last > now) last = now;
    else if (last < floor) last = floor;
  }
  if (now === last) return;
  const logs = data().reminder_log;
  const due = dueBetween(readDiary(), last, now).filter((d) => !logs[d.id]);
  last = now;
  try {
    localStorage.setItem(KEY, now);
  } catch {
    /* the next visit starts from then */
  }
  const fresh: ReminderLog[] = [];
  /** Tasks of today whose time passed while the diary was closed. */
  const passed: ReminderLog[] = [];
  const all = due.map((d) => {
    const late = minutesBetween(d.due, now) > FRESH;
    const waiting = late && d.source === 'overdue' && d.due.slice(0, 10) === now.slice(0, 10);
    const row = build('reminder_log', { ...d, status: late && !waiting ? 'missed' : 'due', snoozedUntil: null });
    if (waiting) passed.push(row);
    else if (!late) fresh.push(row);
    return row;
  });
  const asleep = rows<'reminder_log'>(logs).filter((l) => l.status === 'snoozed' && l.snoozedUntil && l.snoozedUntil <= now);
  // what was finished, skipped or moved in the meantime needs no second question
  const settled = asleep.filter((l) => isAboutTask(l) && !taskOf(l)).map((l) => build('reminder_log', { ...l, status: 'done', snoozedUntil: null }));
  const woken = asleep.filter((l) => !settled.some((s) => s.id === l.id)).map((l) => build('reminder_log', { ...l, status: 'due', snoozedUntil: null }));
  if (all.length || asleep.length) write([{ table: 'reminder_log', put: [...all, ...settled, ...woken] }]);
  const loud = [...fresh, ...woken, ...passed];
  const tasks = loud.filter(isAboutTask);
  if (tasks.length > 1) {
    const title = `${tasks.length} tasks are waiting for you. 😊`;
    const detail = tasks.map((l) => taskOf(l)?.task.title).filter(Boolean).slice(0, 3).join(', ');
    toast(title, { kind: 'ask', slot: 'task', detail, life: 20_000, answers: [{ label: 'See them', main: true, run: () => void (location.hash = '#/today') }, { label: 'Remind me later', icon: Clock, run: () => tasks.forEach((l) => snoozeReminder(l.id, 60)) }] });
    chime('nudge');
    void notify(title, detail, 'daybook-tasks');
  }
  for (const log of loud.filter((l) => !isAboutTask(l) || tasks.length === 1).slice(0, 3)) ring(log);
  const missed = all.length - fresh.length - passed.length;
  if (missed) toast(missed === 1 ? 'One reminder came due while you were away' : `${missed} reminders came due while you were away`, { detail: 'They are in your notifications.' });
}

export function startReminders() {
  onTick(check);
}

export const finishReminder = (id: string) => patch('reminder_log', id, { status: 'done', snoozedUntil: null });
export const dismissReminder = (id: string) => (dropToast('task'), patch('reminder_log', id, { status: 'dismissed', snoozedUntil: null }));
export const snoozeReminder = (id: string, minutes: number) => patch('reminder_log', id, { status: 'snoozed', snoozedUntil: addMinutes(clock().stamp, minutes) });
export const clearHistory = () => write([{ table: 'reminder_log', remove: rows<'reminder_log'>(data().reminder_log).filter((l) => l.status !== 'due' && l.status !== 'snoozed').map((l) => l.id) }]);
