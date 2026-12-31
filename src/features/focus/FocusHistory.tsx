import { Plus, Timer as TimerIcon, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { LINK_ICON, LinkPicker } from './LinkPicker';
import type { LinkTo } from './timer';
import { remove, rows, saveSettings, useRows, useSettings } from '../../data/store';
import type { FocusSession } from '../../data/types';
import { clock, useToday } from '../../lib/clock';
import { addDays, addMinutes, clockTime, duration, hours, inYear, longDate, mediumDate, relativeDay, stamp, weekdayName, weekOf, type DateKey } from '../../lib/dates';
import { logFocus } from '../../logic/actions';
import { useDiary } from '../../logic/diary';
import { Button, IconButton } from '../../ui/button';
import { BarFigure, Shares } from '../../ui/charts';
import { Empty, Fact, Facts, Panel } from '../../ui/display';
import { DateField } from '../../ui/dates';
import { Field, NumberInput, Stepper, TimeInput } from '../../ui/forms';
import { Dialog, Popover } from '../../ui/overlay';
import { toast, toastUndo } from '../../ui/toast';

const KIND: Record<FocusSession['linkType'], string> = { none: '', task: 'Task', goal: 'Goal', placement: 'Topic', study: 'Study session', project: 'Project' };

/** Every finished stretch of focus, by day. */
export function FocusHistory() {
  const { timeFormat } = useSettings();
  const today = useToday();
  const all = useRows('focus_sessions');
  const [shown, setShown] = useState(8);
  const [adding, setAdding] = useState(false);
  const days = useMemo(() => {
    const map = new Map<DateKey, FocusSession[]>();
    for (const f of all.filter((x) => x.mode === 'focus').sort((a, b) => (a.startedAt < b.startedAt ? 1 : -1))) map.set(f.date, [...(map.get(f.date) ?? []), f]);
    return [...map].sort((a, b) => (a[0] < b[0] ? 1 : -1));
  }, [all]);
  return (
    <Panel
      i={2}
      title="Sessions"
      actions={
        <Button size="sm" icon={Plus} onClick={() => setAdding(true)}>
          Add one by hand
        </Button>
      }
    >
      {!days.length && (
        <Empty small icon={TimerIcon} title="Nothing here yet">
          Your first session will be written down as soon as it ends.
        </Empty>
      )}
      <ol className="space-y-5">
        {days.slice(0, shown).map(([d, list]) => (
          <li key={d}>
            <h3 className="mb-1 flex items-baseline justify-between gap-3">
              <span className="text-[0.92rem] font-medium" title={longDate(d)}>
                {d < addDays(today, -1) ? mediumDate(d) : relativeDay(d, today)}
              </span>
              <span className="t-note font-mono">{duration(Math.round(list.reduce((n, f) => n + f.minutes, 0)))}</span>
            </h3>
            <ul className="divide-y">
              {list.map((f) => {
                const Icon = LINK_ICON[f.linkType] ?? TimerIcon;
                return (
                  <li key={f.id} className="group flex items-center gap-3 py-2">
                    <Icon size={16} strokeWidth={1.6} className="shrink-0 text-ink-3" aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">{f.label || 'Open focus'}</span>
                      <span className="t-note">
                        {clockTime(f.startedAt.slice(11), timeFormat)} to {clockTime(f.endedAt.slice(11), timeFormat)}
                        {KIND[f.linkType] && `, ${KIND[f.linkType].toLowerCase()}`}
                        {!f.complete && ', ended early'}
                      </span>
                    </span>
                    <span className="font-mono text-[0.88rem]">{duration(Math.round(f.minutes))}</span>
                    <span className="transition lg:opacity-0 lg:group-focus-within:opacity-100 lg:group-hover:opacity-100">
                      <IconButton size="sm" icon={Trash2} label="Delete this session" onClick={() => toastUndo('Session deleted', remove('focus_sessions', f.id))} />
                    </span>
                  </li>
                );
              })}
            </ul>
          </li>
        ))}
      </ol>
      {days.length > shown && (
        <Button size="sm" className="mt-5 w-full" onClick={() => setShown((n) => n + 14)}>
          Show earlier days
        </Button>
      )}
      {adding && <AddSession onClose={() => setAdding(false)} />}
    </Panel>
  );
}

function AddSession({ onClose }: { onClose: () => void }) {
  const today = useToday();
  const now = clock().time;
  const [link, setLink] = useState<LinkTo>({ type: 'none', id: null, label: '' });
  const [date, setDate] = useState(today);
  const [start, setStart] = useState(now);
  const [minutes, setMinutes] = useState(45);
  const save = () => {
    const from = stamp(date, start);
    logFocus({ date, startedAt: from, endedAt: addMinutes(from, minutes), mode: 'focus', planned: minutes, minutes, complete: true, linkType: link.type, linkId: link.id, label: link.label });
    onClose();
    toast(`${duration(minutes)} of focus added`, { kind: 'done' });
  };
  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      size="sm"
      title="Add a session"
      description="For focus that happened away from the timer."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" onClick={save} disabled={!start || minutes < 1}>
            Add it
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <Field label="What for" group optional>
          <LinkPicker value={link} onChange={setLink} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Day" group>
            <DateField value={date} max={today} quick={false} onChange={(d) => d && setDate(d)} label="Day" />
          </Field>
          <Field label="Started at">
            <TimeInput value={start} onChange={(v) => v && setStart(v)} />
          </Field>
        </div>
        <Field label="How long">
          <NumberInput value={minutes} min={1} max={720} suffix="minutes" onChange={setMinutes} label="Minutes" />
        </Field>
      </div>
    </Dialog>
  );
}

/** What the sessions add up to. */
export function FocusNumbers() {
  const diary = useDiary();
  const s = useSettings();
  const { today } = diary;
  const week = weekOf(today, s.weekStart);
  const data = week.map((d) => ({ label: weekdayName(d, 'short'), full: longDate(d), values: { focus: inYear(d) && d <= today ? diary.day(d).focusMinutes : null } }));
  const total = useMemo(() => {
    const focus = rows<'focus_sessions'>(diary.t.focus_sessions).filter((f) => f.mode === 'focus');
    const watch = rows<'stopwatch_sessions'>(diary.t.stopwatch_sessions).filter((w) => w.countsAsFocus);
    const where = new Map<string, number>();
    const month = today.slice(0, 7);
    for (const f of focus) if (f.date.startsWith(month)) where.set(f.label || 'Open focus', (where.get(f.label || 'Open focus') ?? 0) + f.minutes);
    return { minutes: focus.reduce((n, f) => n + f.minutes, 0) + watch.reduce((n, w) => n + w.ms / 60_000, 0), sessions: focus.length + watch.length, where: [...where].sort((a, b) => b[1] - a[1]).slice(0, 5) };
  }, [diary, today]);
  const now = diary.day(today).focusMinutes;
  return (
    <div className="grid gap-5">
      <Panel i={3} title="Today">
        <p className="flex items-baseline gap-2">
          <span className="t-figure text-[2.3rem] leading-none">{duration(Math.round(now))}</span>
          <Popover
            trigger={
              <button type="button" className="rounded-md text-[0.9rem] text-ink-2 underline decoration-line underline-offset-4 transition hover:text-ink">
                of {duration(s.focusTarget)}
              </button>
            }
          >
            <p className="t-label mb-2.5">How much focus makes a good day?</p>
            <Stepper value={s.focusTarget} min={15} max={720} step={15} format={duration} label="Daily focus target" onChange={(focusTarget) => saveSettings({ focusTarget })} />
          </Popover>
        </p>
        <Facts cols="grid-cols-2" className="mt-5">
          <Fact label="This year" value={hours(total.minutes)} unit="hours" />
          <Fact label="Sessions" value={total.sessions.toLocaleString('en-US')} detail={total.sessions ? `about ${duration(Math.round(total.minutes / total.sessions))} each` : undefined} />
        </Facts>
      </Panel>
      <Panel i={4}>
        <BarFigure title="This week" explains="Minutes of finished or kept focus on each day, with stopwatch time you chose to count." data={data} series={[{ key: 'focus', label: 'Focus', tint: 'amber' }]} unit="minutes" format={(n) => duration(Math.round(n))} target={{ value: s.focusTarget, label: 'Daily target' }} height={150} empty={data.every((d) => !d.values.focus) ? 'No focus yet this week.' : undefined} />
      </Panel>
      {total.where.length > 1 && (
        <Panel i={5} title="Where it went this month">
          <Shares label="Focus this month" tint="amber" items={total.where.map(([label, minutes]) => ({ id: label, label, value: minutes, text: duration(Math.round(minutes)) }))} />
        </Panel>
      )}
    </div>
  );
}
