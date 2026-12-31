import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { addDays, addMonths, clampToYear, dayNumber, FIRST_DAY, fullDate, inYear, LAST_DAY, longDate, mediumDate, monthGrid, monthName, monthOf, MONTHS, relativeDay, shortDate, weekdayLabels, weekStartOf, type DateKey } from '../lib/dates';
import { describeRecurrence, type Recurrence } from '../lib/recurrence';
import { useSettings } from '../data/store';
import { useToday } from '../lib/clock';
import { cn } from './cn';
import { Popover } from './overlay';
import { IconButton } from './button';
import { Select, Stepper } from './forms';

/** One month to pick a day from. Arrow keys move, Page Up and Page Down change month. */
export function MonthPicker({ value, onPick, min = FIRST_DAY, max = LAST_DAY, mark }: { value: DateKey | null; onPick: (d: DateKey) => void; min?: DateKey; max?: DateKey; mark?: (d: DateKey) => boolean }) {
  const today = useToday();
  const { weekStart } = useSettings();
  const [cursor, setCursor] = useState<DateKey>(value ?? (today > max ? max : today < min ? min : today));
  const month = monthOf(cursor);
  const grid = useRef<HTMLDivElement>(null);
  const moved = useRef(false);
  useEffect(() => {
    if (moved.current) grid.current?.querySelector<HTMLButtonElement>(`[data-day="${cursor}"]`)?.focus();
    moved.current = false;
  }, [cursor]);
  const go = (d: DateKey) => {
    moved.current = true;
    setCursor(d < min ? min : d > max ? max : d);
  };
  const turn = (n: number) => {
    const m = addMonths(month, n);
    const d = `${m}-01`;
    setCursor(d < min ? min : d > max ? max : d);
  };
  const keys = (e: KeyboardEvent) => {
    const n = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    if (n) {
      e.preventDefault();
      go(addDays(cursor, n));
    } else if (e.key === 'PageUp' || e.key === 'PageDown') {
      e.preventDefault();
      moved.current = true;
      turn(e.key === 'PageUp' ? -1 : 1);
    }
  };
  return (
    <div className="w-[17.5rem] select-none">
      <div className="mb-2 flex items-center justify-between">
        <IconButton icon={ChevronLeft} label="Previous month" tip={false} disabled={month <= monthOf(min)} onClick={() => turn(-1)} />
        <span className="font-serif text-[1.02rem] font-medium">
          {monthName(month)} <span className="text-ink-3">{month.slice(0, 4)}</span>
        </span>
        <IconButton icon={ChevronRight} label="Next month" tip={false} disabled={month >= monthOf(max)} onClick={() => turn(1)} />
      </div>
      <div className="grid grid-cols-7 text-center">
        {weekdayLabels(weekStart, 'narrow').map((d, i) => (
          <span key={i} className="t-note pb-1">
            {d}
          </span>
        ))}
      </div>
      <div ref={grid} role="grid" aria-label={monthName(month)} onKeyDown={keys} className="grid grid-cols-7">
        {monthGrid(month, weekStart)
          .flat()
          .map((d) => {
            const outside = monthOf(d) !== month;
            const off = d < min || d > max;
            const on = d === value;
            return (
              <button
                key={d}
                type="button"
                data-day={d}
                disabled={off}
                tabIndex={d === cursor ? 0 : -1}
                aria-label={longDate(d)}
                aria-pressed={on}
                onClick={() => onPick(d)}
                className={cn('relative grid aspect-square place-items-center rounded-full font-mono text-[0.82rem] transition', on ? 'bg-accent text-on-accent' : 'hover:bg-well-2', outside && !on && 'text-ink-3 opacity-55', off && 'pointer-events-none opacity-20', d === today && !on && 'ring-1 ring-accent ring-inset')}
              >
                {+d.slice(8)}
                {mark?.(d) && <span className={cn('absolute bottom-1 size-1 rounded-full', on ? 'bg-on-accent' : 'bg-accent')} />}
              </button>
            );
          })}
      </div>
    </div>
  );
}

export function DateField({ value, onChange, label, min = FIRST_DAY, max = LAST_DAY, clearable, className, placeholder = 'Pick a day', quick = true }: { value: DateKey | null; onChange: (d: DateKey | null) => void; label: string; min?: DateKey; max?: DateKey; clearable?: boolean; className?: string; placeholder?: string; quick?: boolean }) {
  const [open, setOpen] = useState(false);
  const today = useToday();
  const pick = (d: DateKey | null) => {
    onChange(d);
    setOpen(false);
  };
  const quicks = [today, addDays(today, 1), addDays(today, 7)].filter((d) => d >= min && d <= max);
  return (
    <Popover
      open={open}
      onOpenChange={setOpen}
      trigger={
        <button
          type="button"
          aria-label={`${label}: ${value ? longDate(value) : 'not set'}`}
          className={cn('flex h-10 w-full items-center gap-2.5 rounded-control border border-transparent bg-well px-3.5 text-left transition hover:bg-well-2 data-[state=open]:border-accent', !value && 'text-ink-3', className)}
        >
          <CalendarDays size={16} strokeWidth={1.75} className="shrink-0 text-ink-3" aria-hidden />
          <span className="min-w-0 flex-1 truncate">{value ? (value === today ? `Today, ${mediumDate(value)}` : mediumDate(value)) : placeholder}</span>
        </button>
      }
    >
      <MonthPicker value={value} onPick={pick} min={min} max={max} />
      {(quick || clearable) && (
        <div className="mt-3 flex flex-wrap gap-1.5 border-t pt-3">
          {quick &&
            quicks.map((d, i) => (
              <button key={d} type="button" onClick={() => pick(d)} className="h-8 rounded-lg bg-well px-3 text-[0.82rem] transition hover:bg-well-2">
                {i < 2 ? relativeDay(d, today) : 'In a week'}
              </button>
            ))}
          {clearable && value && (
            <button type="button" onClick={() => pick(null)} className="ml-auto h-8 rounded-lg px-3 text-[0.82rem] text-ink-3 transition hover:bg-well hover:text-ink">
              Clear
            </button>
          )}
        </div>
      )}
    </Popover>
  );
}

const PRESETS = [
  { id: 'none', label: 'Does not repeat' },
  { id: 'daily', label: 'Every day' },
  { id: 'weekdays', label: 'Every weekday' },
  { id: 'weekly', label: 'Every week' },
  { id: 'monthly', label: 'Every month' },
  { id: 'custom', label: 'Custom' },
] as const;
type Preset = (typeof PRESETS)[number]['id'];
const presetOf = (r: Recurrence | null): Preset => {
  if (!r) return 'none';
  if (r.interval !== 1 || r.until) return 'custom';
  if (r.freq === 'daily') return 'daily';
  if (r.freq === 'monthly') return 'monthly';
  if (r.freq === 'yearly') return 'custom';
  const days = r.weekdays ?? [];
  if (days.length === 5 && !days.includes(0) && !days.includes(6)) return 'weekdays';
  return days.length <= 1 ? 'weekly' : 'custom';
};

export function RepeatField({ value, onChange, start }: { value: Recurrence | null; onChange: (r: Recurrence | null) => void; start: DateKey }) {
  const [custom, setCustom] = useState(presetOf(value) === 'custom');
  const { weekStart } = useSettings();
  const preset: Preset = custom && value ? 'custom' : presetOf(value);
  const choose = (p: Preset) => {
    setCustom(p === 'custom');
    if (p === 'none') onChange(null);
    else if (p === 'daily') onChange({ freq: 'daily', interval: 1 });
    else if (p === 'weekdays') onChange({ freq: 'weekly', interval: 1, weekdays: [1, 2, 3, 4, 5] });
    else if (p === 'weekly') onChange({ freq: 'weekly', interval: 1, weekdays: [new Date(`${start}T00:00Z`).getUTCDay()] });
    else if (p === 'monthly') onChange({ freq: 'monthly', interval: 1 });
    else onChange(value ?? { freq: 'daily', interval: 2 });
  };
  const days = value?.weekdays ?? [];
  const labels = weekdayLabels(weekStart, 'narrow');
  const names = weekdayLabels(weekStart, 'long');
  return (
    <div className="space-y-3">
      <Select value={preset} onChange={choose} options={PRESETS} label="Repeat" />
      {preset === 'custom' && value && (
        <div className="space-y-3 rounded-well bg-well p-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="t-label">Every</span>
            <Stepper value={value.interval} min={1} max={30} onChange={(interval) => onChange({ ...value, interval })} label="interval" />
            <Select
              className="w-32"
              label="Unit"
              value={value.freq}
              onChange={(freq) => onChange({ ...value, freq, weekdays: freq === 'weekly' ? (days.length ? days : [new Date(`${start}T00:00Z`).getUTCDay()]) : undefined })}
              options={[
                { id: 'daily', label: value.interval > 1 ? 'days' : 'day' },
                { id: 'weekly', label: value.interval > 1 ? 'weeks' : 'week' },
                { id: 'monthly', label: value.interval > 1 ? 'months' : 'month' },
              ]}
            />
          </div>
          {value.freq === 'weekly' && (
            <div className="flex gap-1.5" role="group" aria-label="Days of the week">
              {labels.map((l, i) => {
                const d = (i + weekStart) % 7;
                const on = days.includes(d);
                return (
                  <button
                    key={d}
                    type="button"
                    aria-pressed={on}
                    aria-label={names[i]}
                    onClick={() => {
                      const next = on ? days.filter((x) => x !== d) : [...days, d];
                      if (next.length) onChange({ ...value, weekdays: next });
                    }}
                    className={cn('size-9 rounded-full text-[0.84rem] transition', on ? 'bg-accent text-on-accent' : 'bg-well hover:bg-well-2')}
                  >
                    {l}
                  </button>
                );
              })}
            </div>
          )}
          <div className="flex items-center gap-2">
            <span className="t-label shrink-0">Until</span>
            <DateField value={value.until ?? null} min={start} clearable quick={false} placeholder="The end of the year" label="Repeat until" onChange={(until) => onChange({ ...value, until: until ?? undefined })} />
          </div>
        </div>
      )}
      {value && <p className="t-note">{describeRecurrence(value, start)}</p>}
    </div>
  );
}

/** A date small enough to sit inside a line of text. */
export function DateChip({ value, onChange, label, min = FIRST_DAY, max = LAST_DAY, placeholder = 'Add a date', prefix = '' }: { value: DateKey | null; onChange: (d: DateKey | null) => void; label: string; min?: DateKey; max?: DateKey; placeholder?: string; prefix?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <Popover
      open={open}
      onOpenChange={setOpen}
      trigger={
        <button type="button" aria-label={`${label}: ${value ? longDate(value) : 'not set'}`} className={cn('rounded-md px-1.5 py-0.5 text-[0.8rem] transition hover:bg-well-2 data-[state=open]:bg-well-2', value ? 'text-ink-2' : 'text-ink-3')}>
          {value ? `${prefix}${mediumDate(value)}` : placeholder}
        </button>
      }
    >
      <MonthPicker
        value={value}
        min={min}
        max={max}
        onPick={(d) => {
          onChange(d);
          setOpen(false);
        }}
      />
      {value && (
        <button
          type="button"
          onClick={() => {
            onChange(null);
            setOpen(false);
          }}
          className="mt-2 h-8 w-full rounded-lg text-[0.82rem] text-ink-3 transition hover:bg-well hover:text-ink"
        >
          Clear
        </button>
      )}
    </Popover>
  );
}

/** Steps through days, weeks or months, and says where it stands. Days still ahead are reachable only when `ahead` is set. */
export function PeriodNav({ span, at, onGo, ahead, className }: { span: 'day' | 'week' | 'month'; at: DateKey; onGo: (d: DateKey) => void; ahead?: boolean; className?: string }) {
  const today = useToday();
  const { weekStart } = useSettings();
  const start = span === 'day' ? at : span === 'week' ? weekStartOf(at, weekStart) : `${monthOf(at)}-01`;
  const shift = (n: number): DateKey | null => {
    if (span === 'month') {
      const m = addMonths(monthOf(at), n);
      return MONTHS.includes(m) ? `${m}-01` : null;
    }
    const d = addDays(start, span === 'day' ? n : 7 * n);
    return inYear(d) || (span === 'week' && inYear(addDays(d, 6))) ? clampToYear(d) : null;
  };
  const back = shift(-1);
  const next = shift(1);
  const from = clampToYear(start);
  const to = clampToYear(addDays(start, 6));
  const label = span === 'day' ? (at === today ? 'Today' : fullDate(at)) : span === 'month' ? monthName(monthOf(at)) : `${shortDate(from)} to ${monthOf(from) === monthOf(to) ? dayNumber(to) : shortDate(to)}`;
  return (
    <div role="group" aria-label={`Choose a ${span}`} className={cn('flex items-center gap-0.5', className)}>
      <IconButton icon={ChevronLeft} label={`Previous ${span}`} disabled={!back} onClick={() => back && onGo(back)} />
      <span aria-live="polite" className="min-w-24 px-1 text-center text-[0.86rem] whitespace-nowrap">
        {label}
      </span>
      <IconButton icon={ChevronRight} label={`Next ${span}`} disabled={!next || (!ahead && next > today)} onClick={() => next && onGo(next)} />
    </div>
  );
}
