import { AlarmClock, BellOff, BellRing, CalendarClock, Check, Clock, Pause, Pencil, Play, Plus, SkipForward, Trash2, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { create } from 'zustand';
import { clearHistory, dismissReminder, finishReminder, skipAndSay, snoozeReminder, taskOf } from './engine';
import { openReschedule } from '../today/Reschedule';
import { setTaskDone } from '../../logic/actions';
import { createNew, edit } from '../capture/capture';
import { patch, remove, useRows, useSettings } from '../../data/store';
import { notifyState } from '../../lib/alerts';
import { useClock } from '../../lib/clock';
import { clockTime, relativeDay } from '../../lib/dates';
import { describeRecurrence } from '../../lib/recurrence';
import { nextRing } from '../../logic/reminders';
import type { Reminder, ReminderLog } from '../../data/types';
import { Button, IconButton } from '../../ui/button';
import { cn } from '../../ui/cn';
import { Empty } from '../../ui/display';
import { Segmented } from '../../ui/forms';
import { ask, Menu, Sheet } from '../../ui/overlay';
import { toastUndo } from '../../ui/toast';

export const useCenter = create<{ open: boolean }>()(() => ({ open: false }));
export const openCenter = () => useCenter.setState({ open: true });

const STATUS: Record<ReminderLog['status'], string> = { due: 'Due', snoozed: 'Snoozed', done: 'Done', dismissed: 'Dismissed', missed: 'Missed while away' };

/** Everything that has rung, will ring, or was put off. */
export function NotificationCenter() {
  const open = useCenter((s) => s.open);
  const [tab, setTab] = useState<'now' | 'set' | 'past'>('now');
  const logs = useRows('reminder_log');
  const reminders = useRows('reminders');
  const { browserNotifications, timeFormat } = useSettings();
  const now = useClock((c) => c.stamp);
  const today = useClock((c) => c.today);
  const sorted = useMemo(() => logs.slice().sort((a, b) => (a.due < b.due ? 1 : -1)), [logs]);
  const waiting = sorted.filter((l) => l.status === 'due' || l.status === 'snoozed' || l.status === 'missed');
  const past = sorted.filter((l) => l.status === 'done' || l.status === 'dismissed').slice(0, 60);
  const when = (s: string) => `${relativeDay(s.slice(0, 10), today)}, ${clockTime(s.slice(11), timeFormat)}`;
  const system = notifyState();
  const upcoming = reminders.map((r) => ({ r, next: nextRing(r, now) })).sort((a, b) => ((a.next ?? '9') < (b.next ?? '9') ? -1 : 1));

  return (
    <Sheet open={open} onOpenChange={(o) => useCenter.setState({ open: o })} title="Notifications" description={browserNotifications && system === 'granted' ? 'Shown here and by your browser while DAYBOOK is open.' : 'Shown here while DAYBOOK is open.'}>
      <Segmented
        value={tab}
        onChange={setTab}
        label="Notifications"
        className="mb-5 w-full"
        options={[
          { id: 'now', label: waiting.length ? `Waiting (${waiting.length})` : 'Waiting' },
          { id: 'set', label: 'Reminders' },
          { id: 'past', label: 'History' },
        ]}
      />
      {tab === 'now' &&
        (waiting.length ? (
          <ul className="space-y-2.5">
            {waiting.map((l) => {
              const item = taskOf(l);
              return (
              <li key={l.id} className="rounded-[14px] bg-well p-4">
                <div className="flex items-start gap-3">
                  <span className={cn('mt-1.5 size-2 shrink-0 rounded-full', l.status === 'due' ? 'bg-accent' : 'bg-ink-3/60')} />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{l.link ? <Link to={l.link} onClick={() => useCenter.setState({ open: false })} className="hover:underline">{l.title}</Link> : l.title}</p>
                    {l.body && <p className="t-label mt-0.5">{l.body}</p>}
                    <p className="t-note mt-1.5">{l.status === 'snoozed' && l.snoozedUntil ? `Back at ${when(l.snoozedUntil)}` : `${STATUS[l.status]}, ${when(l.due)}`}</p>
                  </div>
                  <IconButton icon={X} label="Dismiss" onClick={() => dismissReminder(l.id)} className="-mt-1 -mr-1" />
                </div>
                <div className="mt-3 flex flex-wrap gap-2 pl-5">
                  <Button size="sm" icon={Check} variant="primary" onClick={() => (item ? (useCenter.setState({ open: false }), setTimeout(() => setTaskDone(item, true), 320)) : finishReminder(l.id))}>
                    {item ? 'Mark completed' : 'Done'}
                  </Button>
                  <Menu
                    align="start"
                    trigger={
                      <Button size="sm" icon={Clock}>
                        Snooze
                      </Button>
                    }
                    items={[
                      { label: '10 minutes', onSelect: () => snoozeReminder(l.id, 10) },
                      { label: '30 minutes', onSelect: () => snoozeReminder(l.id, 30) },
                      { label: '1 hour', onSelect: () => snoozeReminder(l.id, 60) },
                      { label: '3 hours', onSelect: () => snoozeReminder(l.id, 180) },
                      { label: 'Tomorrow, same time', onSelect: () => snoozeReminder(l.id, 1440) },
                    ]}
                  />
                  {item && (
                    <>
                      <Button size="sm" icon={CalendarClock} onClick={() => (useCenter.setState({ open: false }), openReschedule(item))}>
                        Reschedule
                      </Button>
                      <Button size="sm" icon={SkipForward} onClick={() => skipAndSay(item)}>
                        Skip
                      </Button>
                    </>
                  )}
                </div>
              </li>
              );
            })}
          </ul>
        ) : (
          <Empty icon={BellRing} title="All quiet">
            Reminders that ring will wait here until you deal with them.
          </Empty>
        ))}
      {tab === 'set' && (
        <>
          <Button icon={Plus} onClick={() => createNew('reminder')} className="mb-4 w-full">
            New reminder
          </Button>
          {upcoming.length ? (
            <ul className="divide-y">
              {upcoming.map(({ r, next }) => (
                <ReminderRow key={r.id} r={r} next={next ? when(next) : null} />
              ))}
            </ul>
          ) : (
            <Empty icon={AlarmClock} title="No reminders set">
              Set one here, or add one to any task, event or habit.
            </Empty>
          )}
          <p className="t-note mt-5">
            Water, bedtime and journal reminders are in{' '}
            <Link to="/settings#reminders" onClick={() => useCenter.setState({ open: false })} className="underline underline-offset-2">
              Settings
            </Link>
            .
          </p>
        </>
      )}
      {tab === 'past' &&
        (past.length ? (
          <>
            <ul className="divide-y">
              {past.map((l) => (
                <li key={l.id} className="flex items-baseline gap-3 py-2.5">
                  <span className="min-w-0 flex-1 truncate">{l.title}</span>
                  <span className="t-note shrink-0">
                    {STATUS[l.status]}, {when(l.due)}
                  </span>
                </li>
              ))}
            </ul>
            <Button size="sm" variant="ghost" icon={Trash2} className="mt-4" onClick={async () => (await ask({ title: 'Clear reminder history?', body: 'Reminders themselves are kept.', confirm: 'Clear', danger: true })) && clearHistory()}>
              Clear history
            </Button>
          </>
        ) : (
          <Empty icon={BellOff} title="No history yet">
            Reminders you finish or dismiss are kept here.
          </Empty>
        ))}
    </Sheet>
  );
}

function ReminderRow({ r, next }: { r: Reminder; next: string | null }) {
  const { timeFormat } = useSettings();
  const pattern = r.everyMinutes ? `Every ${r.everyMinutes} min until ${clockTime(r.untilTime!, timeFormat)}` : describeRecurrence(r.repeat, r.date);
  return (
    <li className="flex items-center gap-2 py-3">
      <button type="button" onClick={() => edit('reminder', r)} className="min-w-0 flex-1 rounded-lg text-left">
        <span className={cn('block truncate', !r.active && 'text-ink-3')}>{r.title}</span>
        <span className="t-note block">
          {r.active ? (next ? next : 'Finished') : 'Paused'} · {pattern}
        </span>
      </button>
      <IconButton icon={r.active ? Pause : Play} label={r.active ? 'Pause' : 'Resume'} onClick={() => patch('reminders', r.id, { active: !r.active })} />
      <IconButton icon={Pencil} label="Edit" onClick={() => edit('reminder', r)} />
      <IconButton
        icon={Trash2}
        label="Delete"
        onClick={async () => {
          if (await ask({ title: 'Delete this reminder?', body: r.title, confirm: 'Delete', danger: true })) toastUndo('Reminder deleted', remove('reminders', r.id));
        }}
      />
    </li>
  );
}
