import { saveSettings, useSettings } from '../../data/store';
import type { Settings } from '../../data/types';
import { Select, Stepper, Switch, TimeInput } from '../../ui/forms';
import { cn } from '../../ui/cn';

type Simple = Exclude<keyof Settings['nudges'], 'water' | 'tasks' | 'overdue'>;
const TEXT: Record<Simple, { label: string; about: string }> = {
  bedtime: { label: 'Time to wind down', about: 'A quiet word in the evening' },
  wake: { label: 'Time to wake up', about: 'A gentle start' },
  journal: { label: 'Write a few lines', about: 'An invitation to the journal' },
  wrapUp: { label: 'Look back at the day', about: 'What is done, and what can wait' },
};

/** A reminder that comes every day at one time. */
export function Nudge({ id, label, className }: { id: Simple; label?: string; className?: string }) {
  const { nudges } = useSettings();
  const n = nudges[id];
  const set = (change: Partial<typeof n>) => saveSettings({ nudges: { ...nudges, [id]: { ...n, ...change } } });
  return (
    <div className={cn('flex min-h-12 items-center gap-4 py-1.5', className)}>
      <Switch checked={n.on} onChange={(on) => set({ on })} label={label ?? TEXT[id].label} />
      <span className="min-w-0 flex-1 leading-tight">
        {label ?? TEXT[id].label}
        <span className="t-note block">{TEXT[id].about}</span>
      </span>
      <TimeInput value={n.time} onChange={(time) => time && set({ time })} aria-label={`${TEXT[id].label}, time`} className={cn('!w-32 shrink-0', !n.on && 'opacity-55')} />
    </div>
  );
}

/** Before a task, and after its time has passed. */
export function TaskNudges({ className }: { className?: string }) {
  const { nudges } = useSettings();
  const { tasks, overdue } = nudges;
  const minutes = (n: number) => (n ? `${n} min` : 'on time');
  return (
    <div className={className}>
      <div className="flex min-h-12 flex-wrap items-center gap-x-4 gap-y-1 py-1.5">
        <Switch checked={tasks.on} onChange={(on) => saveSettings({ nudges: { ...nudges, tasks: { ...tasks, on } } })} label="Before a task begins" />
        <span className="min-w-0 flex-1 leading-tight">
          Before a task begins
          <span className="t-note block">For tasks with a time, unless they carry a reminder of their own</span>
        </span>
        {tasks.on && <Stepper value={tasks.lead} min={0} max={120} step={5} format={minutes} label="How long before a task" onChange={(lead) => saveSettings({ nudges: { ...nudges, tasks: { ...tasks, lead } } })} />}
      </div>
      <div className="flex min-h-12 flex-wrap items-center gap-x-4 gap-y-1 py-1.5">
        <Switch checked={overdue.on} onChange={(on) => saveSettings({ nudges: { ...nudges, overdue: { ...overdue, on } } })} label="When a task is still waiting" />
        <span className="min-w-0 flex-1 leading-tight">
          When a task is still waiting
          <span className="t-note block">One gentle question after its time has passed</span>
        </span>
        {overdue.on && <Stepper value={overdue.after} min={0} max={120} step={5} format={minutes} label="How long after its time" onChange={(after) => saveSettings({ nudges: { ...nudges, overdue: { ...overdue, after } } })} />}
      </div>
    </div>
  );
}

const EVERY = [
  { id: '30', label: 'Every 30 minutes' },
  { id: '60', label: 'Every hour' },
  { id: '90', label: 'Every 90 minutes' },
  { id: '120', label: 'Every 2 hours' },
  { id: '180', label: 'Every 3 hours' },
  { id: '240', label: 'Every 4 hours' },
];
/** Water comes at an interval, inside waking hours. */
export function WaterNudge({ className }: { className?: string }) {
  const { nudges } = useSettings();
  const n = nudges.water;
  const set = (change: Partial<typeof n>) => saveSettings({ nudges: { ...nudges, water: { ...n, ...change } } });
  return (
    <div className={className}>
      <div className="flex min-h-12 items-center gap-4 py-1.5">
        <Switch checked={n.on} onChange={(on) => set({ on })} label="Remind me to drink water" />
        <span className="min-w-0 flex-1 leading-tight">
          Remind me to drink water
          <span className="t-note block">At an interval, within the hours you choose</span>
        </span>
      </div>
      {n.on && (
        <div className="mt-1 mb-2 grid grid-cols-2 gap-3 sm:grid-cols-[1.4fr_1fr_1fr]">
          <Select value={String(n.every)} onChange={(v) => set({ every: Number(v) })} options={EVERY.some((e) => e.id === String(n.every)) ? EVERY : [...EVERY, { id: String(n.every), label: `Every ${n.every} minutes` }]} label="How often" className="max-sm:col-span-2" />
          <TimeInput value={n.from} onChange={(from) => from && set({ from })} aria-label="From" />
          <TimeInput value={n.to} onChange={(to) => to && set({ to })} aria-label="Until" />
        </div>
      )}
    </div>
  );
}
export const ONLY_OPEN = 'Reminders ring while Daybook is open in a tab, even in the background. Anything missed is waiting in the notification centre when you return.';
