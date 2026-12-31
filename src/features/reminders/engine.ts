/** Rings what is due while DAYBOOK is open, and quietly lists what came due while it was closed. */
import { chime, notify } from '../../lib/alerts';
import { clock, onTick } from '../../lib/clock';
import { isLeader } from '../../lib/leader';
import { addMinutes, minutesBetween, type Stamp } from '../../lib/dates';
import { build, data, patch, rows, write } from '../../data/store';
import { readDiary } from '../../logic/diary';
import { dueBetween } from '../../logic/reminders';
import type { ReminderLog } from '../../data/types';
import { toast } from '../../ui/toast';

const KEY = 'daybook:last-check';
/** Older than this when noticed counts as missed rather than due now. */
const FRESH = 10;

let last: Stamp = '';

function ring(log: Pick<ReminderLog, 'title' | 'body' | 'id' | 'source'>) {
  toast(log.title, { detail: log.body, life: 9000, action: { label: 'Done', run: () => finishReminder(log.id) } });
  chime('nudge');
  void notify(log.title, log.body, log.id);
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
  const all = due.map((d) => {
    const late = minutesBetween(d.due, now) > FRESH;
    const row = build('reminder_log', { ...d, status: late ? 'missed' : 'due', snoozedUntil: null });
    if (!late) fresh.push(row);
    return row;
  });
  const woken = rows<'reminder_log'>(logs).filter((l) => l.status === 'snoozed' && l.snoozedUntil && l.snoozedUntil <= now).map((l) => ({ ...l, status: 'due' as const, snoozedUntil: null }));
  if (all.length || woken.length) write([{ table: 'reminder_log', put: [...all, ...woken] }]);
  for (const log of [...fresh, ...woken].slice(0, 3)) ring(log);
  const missed = all.length - fresh.length;
  if (missed) toast(missed === 1 ? 'One reminder came due while you were away' : `${missed} reminders came due while you were away`, { detail: 'They are in your notifications.' });
}

export function startReminders() {
  onTick(check);
}

export const finishReminder = (id: string) => patch('reminder_log', id, { status: 'done', snoozedUntil: null });
export const dismissReminder = (id: string) => patch('reminder_log', id, { status: 'dismissed', snoozedUntil: null });
export const snoozeReminder = (id: string, minutes: number) => patch('reminder_log', id, { status: 'snoozed', snoozedUntil: addMinutes(clock().stamp, minutes) });
export const clearHistory = () => write([{ table: 'reminder_log', remove: rows<'reminder_log'>(data().reminder_log).filter((l) => l.status !== 'due' && l.status !== 'snoozed').map((l) => l.id) }]);
