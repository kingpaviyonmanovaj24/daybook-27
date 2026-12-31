import './dots.css';
import { memo, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { dotOf, type Dot } from '../../logic/year';
import type { Diary } from '../../logic/diary';
import type { Lens } from '../../logic/score';
import { addDays, clampToYear, dayNumber, monthDays, monthName, MONTHS, weekday, weekdayLabels, type DateKey, type MonthKey } from '../../lib/dates';
import { cn } from '../../ui/cn';

const LABELLED = [1, 5, 10, 15, 20, 25, 31];

const DotButton = memo(function DotButton({ dot, m, d, today, open, stop }: { dot: Dot; m: number; d: number; today: boolean; open: boolean; stop: boolean }) {
  const hollow = dot.color === null ? (dot.status === 'rest' ? 'rest' : dot.status === 'unmarked' ? 'open' : undefined) : undefined;
  return (
    <button
      type="button"
      className="year-dot"
      data-date={dot.date}
      data-status={dot.status}
      data-hollow={hollow}
      data-complete={dot.complete || undefined}
      data-milestone={dot.milestone || undefined}
      data-today={today || undefined}
      aria-label={dot.words}
      aria-haspopup="dialog"
      aria-expanded={open}
      tabIndex={stop ? 0 : -1}
      style={{ '--m': m, '--d': d, '--s': dot.size, ...(dot.color ? { '--c': dot.color } : {}) } as CSSProperties}
    />
  );
}, same);
function same(a: { dot: Dot; today: boolean; open: boolean; stop: boolean }, b: { dot: Dot; today: boolean; open: boolean; stop: boolean }) {
  return a.today === b.today && a.open === b.open && a.stop === b.stop && a.dot.words === b.dot.words && a.dot.size === b.dot.size && a.dot.color === b.dot.color && a.dot.status === b.dot.status && a.dot.complete === b.dot.complete;
}

interface GridProps {
  diary: Diary;
  lens: Lens;
  /** The day whose details are open. */
  open?: DateKey | null;
  onOpen: (date: DateKey, anchor: HTMLElement) => void;
  /** Months down and days across, or twelve small calendars. */
  layout?: 'year' | 'months';
  onMonth?: (m: MonthKey) => void;
  notes?: Record<MonthKey, string>;
}

/** 365 dots. One listener and one hint serve them all. */
export function YearGrid({ diary, lens, open = null, onOpen, layout = 'year', onMonth, notes }: GridProps) {
  const dots = useMemo(() => Object.fromEntries(MONTHS.map((m) => [m, monthDays(m).map((d) => dotOf(diary, d, lens))])), [diary, lens]);
  const root = useRef<HTMLDivElement>(null);
  const [stop, setStop] = useState<DateKey>(diary.today);
  const [hint, setHint] = useState<{ words: string; x: number; y: number } | null>(null);
  const [fresh, setFresh] = useState(true);
  useEffect(() => {
    const id = setTimeout(() => setFresh(false), 1500);
    return () => clearTimeout(id);
  }, []);
  const find = (e: { target: EventTarget }) => (e.target as HTMLElement).closest<HTMLElement>('.year-dot');
  const show = useCallback((el: HTMLElement | null) => {
    if (!el) return setHint(null);
    const r = el.getBoundingClientRect();
    setHint({ words: el.getAttribute('aria-label')!, x: Math.max(130, Math.min(innerWidth - 130, r.left + r.width / 2)), y: r.top });
  }, []);
  const over = (e: ReactPointerEvent) => {
    if (e.pointerType !== 'touch') show(find(e));
  };
  const keys = (e: KeyboardEvent) => {
    const el = find(e);
    if (!el) return;
    const flip = layout === 'year' && matchMedia('(max-width: 767px)').matches;
    const from = el.dataset.date!;
    const month = (n: number) => {
      const next = MONTHS[MONTHS.indexOf(from.slice(0, 7)) + n];
      return next ? monthDays(next)[Math.min(dayNumber(from), monthDays(next).length) - 1]! : from;
    };
    const across = layout === 'months' ? 7 : 0;
    const moves: Record<string, () => DateKey> = {
      ArrowRight: () => (flip ? month(1) : addDays(from, 1)),
      ArrowLeft: () => (flip ? month(-1) : addDays(from, -1)),
      ArrowDown: () => (flip ? addDays(from, 1) : across ? addDays(from, 7) : month(1)),
      ArrowUp: () => (flip ? addDays(from, -1) : across ? addDays(from, -7) : month(-1)),
      Home: () => diary.today,
    };
    const move = moves[e.key];
    if (!move) return;
    e.preventDefault();
    const to = clampToYear(move());
    setStop(to);
    const next = root.current?.querySelector<HTMLElement>(`[data-date="${to}"]`);
    next?.focus();
    show(next ?? null);
  };
  const events = {
    onPointerOver: over,
    onPointerLeave: () => setHint(null),
    onKeyDown: keys,
    onBlur: () => setHint(null),
    onClick: (e: { target: EventTarget }) => {
      const el = find(e);
      if (!el) return;
      setHint(null);
      setStop(el.dataset.date!);
      onOpen(el.dataset.date!, el);
    },
  };
  const button = (dot: Dot, m: number) => <DotButton key={dot.date} dot={dot} m={m} d={dayNumber(dot.date)} today={dot.date === diary.today} open={dot.date === open} stop={dot.date === stop} />;
  return (
    <>
      {layout === 'year' ? (
        <div ref={root} role="group" aria-label="Every day of 2027" className="year-dots" data-fresh={fresh || undefined} {...events}>
          {LABELLED.map((d) => (
            <span key={d} aria-hidden className="day-label text-center font-mono text-[0.7rem] text-ink-3 max-md:text-left md:pb-1" style={{ '--d': d } as CSSProperties}>
              {d}
            </span>
          ))}
          {MONTHS.map((m, i) => (
            <span key={m} aria-hidden className="month-label text-[0.8rem] text-ink-2 max-md:pb-1 max-md:text-center" style={{ '--m': i } as CSSProperties}>
              <span className="max-md:hidden">{monthName(m, 'short')}</span>
              <span className="md:hidden">{monthName(m, 'short').charAt(0)}</span>
            </span>
          ))}
          {MONTHS.map((m, i) => dots[m]!.map((dot) => button(dot, i)))}
        </div>
      ) : (
        <div ref={root} role="group" aria-label="2027, month by month" className="grid gap-x-9 gap-y-8 min-[480px]:grid-cols-2 md:grid-cols-3 xl:grid-cols-4" {...events}>
          {MONTHS.map((m, i) => (
            <section key={m} aria-label={monthName(m)}>
              <header className="mb-2 flex items-baseline justify-between gap-3">
                <button type="button" onClick={() => onMonth?.(m)} className={cn('rounded-md font-serif text-[1.1rem] font-medium transition hover:text-accent', m === diary.today.slice(0, 7) && 'text-accent')}>
                  {monthName(m)}
                </button>
                <span className="t-note">{notes?.[m]}</span>
              </header>
              <div className="grid grid-cols-7">
                {weekdayLabels(diary.settings.weekStart, 'narrow').map((w, n) => (
                  <span key={n} aria-hidden className="pb-1 text-center text-[0.68rem] text-ink-3">
                    {w}
                  </span>
                ))}
                {Array.from({ length: (weekday(`${m}-01`) - diary.settings.weekStart + 7) % 7 }, (_, n) => (
                  <span key={n} />
                ))}
                {dots[m]!.map((dot) => button(dot, i))}
              </div>
            </section>
          ))}
        </div>
      )}
      {hint &&
        createPortal(
          <div aria-hidden className="glass-solid pointer-events-none fixed z-[90] w-max max-w-60 -translate-x-1/2 -translate-y-full !rounded-lg px-2.5 py-1.5 text-[0.8rem] leading-snug text-ink" style={{ left: hint.x, top: hint.y - 7 }}>
            {hint.words}
          </div>,
          document.body,
        )}
    </>
  );
}
