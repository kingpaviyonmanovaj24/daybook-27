import { memo } from 'react';
import { allDone, marksOn, type Layer } from './marks';
import { addDays, dayNumber, inYear, longDate, MONTHS, monthDays, monthName, weekday, weekdayLabels, type DateKey, type MonthKey } from '../../lib/dates';
import type { Diary } from '../../logic/diary';
import { cn, tintVar } from '../../ui/cn';

/** Twelve small months. A mark under a date is the first thing that matters on it. */
export function YearView({ diary, selected, shown, onSelect, onMonth }: { diary: Diary; selected: DateKey; shown: ReadonlySet<Layer>; onSelect: (d: DateKey) => void; onMonth: (m: MonthKey) => void }) {
  return (
    <div className="grid grid-cols-1 gap-x-8 gap-y-7 min-[480px]:grid-cols-2 md:grid-cols-3 2xl:grid-cols-4">
      {MONTHS.map((m) => (
        <MiniMonth key={m} month={m} diary={diary} selected={selected} shown={shown} onSelect={onSelect} onMonth={onMonth} />
      ))}
    </div>
  );
}

const MiniMonth = memo(function MiniMonth({ month, diary, selected, shown, onSelect, onMonth }: { month: MonthKey; diary: Diary; selected: DateKey; shown: ReadonlySet<Layer>; onSelect: (d: DateKey) => void; onMonth: (m: MonthKey) => void }) {
  const start = diary.settings.weekStart;
  const days = monthDays(month);
  const lead = (weekday(days[0]!) - start + 7) % 7;
  const now = diary.today.slice(0, 7) === month;
  return (
    <section aria-label={monthName(month)}>
      <button type="button" onClick={() => onMonth(month)} className={cn('mb-1.5 rounded-md font-serif text-[1.08rem] font-medium transition hover:text-accent', now && 'text-accent')}>
        {monthName(month)}
      </button>
      <div className="grid grid-cols-7">
        {weekdayLabels(start, 'narrow').map((d, i) => (
          <span key={i} className="pb-0.5 text-center text-[0.68rem] text-ink-3">
            {d}
          </span>
        ))}
        {Array.from({ length: lead }, (_, i) => (
          <span key={i} />
        ))}
        {days.map((d) => {
          const marks = marksOn(diary, d, shown);
          // at this distance only dates and one-off tasks matter, unless a single kind of thing was asked for
          const routine = diary.day(d).tasks.every((t) => t.repeats || t.done);
          const top = marks.find((m) => m.layer === 'events') ?? marks.find((m) => m.layer === 'goals') ?? marks.find((m) => !m.settled && !routine && m.layer !== 'habits') ?? (shown.size <= 2 ? marks[0] : undefined);
          const today = d === diary.today;
          return (
            <button
              key={d}
              type="button"
              aria-label={`${longDate(d)}${marks.length ? `, ${marks.length} kinds of entry` : ''}`}
              aria-pressed={d === selected}
              onClick={() => onSelect(d)}
              className={cn('relative grid aspect-square place-items-center rounded-full font-mono text-[0.74rem] transition-colors', today ? 'bg-accent text-on-accent' : d === selected ? 'bg-well-2 ring-1 ring-accent ring-inset' : 'hover:bg-well-2', d < diary.today && !today && 'text-ink-2')}
            >
              {dayNumber(d)}
              {allDone(diary, d) && !today && <span className="absolute inset-[3px] rounded-full ring-[1.3px] ring-sage/80 ring-inset" aria-hidden />}
              {top && <span className="absolute bottom-[2px] size-1 rounded-full" style={{ background: today ? 'var(--on-accent)' : tintVar(top.tint) }} aria-hidden />}
            </button>
          );
        })}
      </div>
    </section>
  );
});

export const nextIn = (d: DateKey, n: number) => (inYear(addDays(d, n)) ? addDays(d, n) : d);
