import { Check } from 'lucide-react';
import { memo, useEffect, useRef, type KeyboardEvent } from 'react';
import { EVENT_ICON } from './DayAgenda';
import { allDone, LAYERS, marksOn, type Layer, type Mark } from './marks';
import { addDays, dayNumber, inYear, longDate, monthGrid, monthOf, weekdayLabels, type DateKey, type MonthKey } from '../../lib/dates';
import type { Diary } from '../../logic/diary';
import { cn, tintVar } from '../../ui/cn';

/** Filled when that part of the day is settled, open while something is still to do. */
export const MarkDot = ({ mark, size = 7 }: { mark: Mark; size?: number }) => (
  <span className="block rounded-full" style={{ width: size, height: size, background: mark.settled ? tintVar(mark.tint) : 'transparent', boxShadow: `inset 0 0 0 1.6px ${tintVar(mark.tint)}` }} />
);

export function MonthView({ diary, month, selected, shown, onSelect, onOpen }: { diary: Diary; month: MonthKey; selected: DateKey; shown: ReadonlySet<Layer>; onSelect: (d: DateKey) => void; onOpen: (d: DateKey) => void }) {
  const start = diary.settings.weekStart;
  const grid = useRef<HTMLDivElement>(null);
  const moved = useRef(false);
  useEffect(() => {
    if (moved.current) grid.current?.querySelector<HTMLButtonElement>(`[data-day="${selected}"]`)?.focus();
    moved.current = false;
  }, [selected]);
  const keys = (e: KeyboardEvent) => {
    const n = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    if (!n || !inYear(addDays(selected, n))) return;
    e.preventDefault();
    moved.current = true;
    onSelect(addDays(selected, n));
  };
  return (
    <div>
      <div className="grid grid-cols-7 border-b pb-2.5">
        {weekdayLabels(start).map((d) => (
          <span key={d} className="t-label text-center sm:pl-3 sm:text-left">
            {d}
          </span>
        ))}
      </div>
      <div ref={grid} role="grid" aria-label={month} onKeyDown={keys} className="grid grid-cols-7">
        {monthGrid(month, start)
          .flat()
          .map((d) => (
            <Cell key={d} date={d} outside={monthOf(d) !== month} selected={d === selected} diary={diary} shown={shown} onSelect={onSelect} onOpen={onOpen} />
          ))}
      </div>
    </div>
  );
}

const Cell = memo(function Cell({ date, outside, selected, diary, shown, onSelect, onOpen }: { date: DateKey; outside: boolean; selected: boolean; diary: Diary; shown: ReadonlySet<Layer>; onSelect: (d: DateKey) => void; onOpen: (d: DateKey) => void }) {
  if (!inYear(date)) return <span className="border-b [&:nth-last-child(-n+7)]:border-b-0" aria-hidden />;
  const today = date === diary.today;
  const marks = marksOn(diary, date, shown);
  const complete = allDone(diary, date);
  const special = shown.has('events') ? diary.day(date).events.map((e) => EVENT_ICON[e.kind]).filter((x) => !!x).slice(0, 2) : [];
  const says = [longDate(date), today && 'today', complete && 'everything done', ...marks.map((m) => `${LAYERS.find((l) => l.id === m.layer)!.label.toLowerCase()}${m.settled ? '' : ' still open'}`)].filter(Boolean).join(', ');
  return (
    <button
      type="button"
      role="gridcell"
      data-day={date}
      aria-label={says}
      aria-selected={selected}
      tabIndex={selected ? 0 : -1}
      onClick={() => (selected ? onOpen(date) : onSelect(date))}
      className={cn(
        'group relative flex h-[3.9rem] flex-col items-center border-b px-1 pt-1.5 text-left transition-colors duration-150 sm:h-[5.4rem] sm:items-stretch sm:px-2.5 sm:pt-2 [&:nth-last-child(-n+7)]:border-b-0',
        selected ? 'rounded-[12px] border-transparent bg-well-2 ring-1 ring-accent/60 ring-inset' : 'hover:bg-well',
        outside && 'opacity-45',
      )}
    >
      <span className="flex items-center justify-between gap-1">
        <span className={cn('t-figure grid size-7 place-items-center rounded-full text-[0.9rem]', today ? 'bg-accent font-medium text-on-accent' : complete ? 'ring-[1.5px] ring-sage ring-inset' : '')}>{dayNumber(date)}</span>
        <span className="flex items-center gap-1 text-ink-2 max-sm:absolute max-sm:top-1 max-sm:right-1">
          {complete && <Check size={13} strokeWidth={2.4} className="text-sage max-sm:hidden" aria-hidden />}
          {special.map((Icon, i) => (
            <Icon key={i} size={13} strokeWidth={1.9} className="max-sm:size-2.5" aria-hidden />
          ))}
        </span>
      </span>
      <span className="mt-auto mb-2 flex min-h-[7px] flex-wrap justify-center gap-[3px] sm:justify-start sm:gap-1 sm:pl-0.5">
        {marks.map((m) => (
          <MarkDot key={m.layer} mark={m} size={6.5} />
        ))}
      </span>
    </button>
  );
});
