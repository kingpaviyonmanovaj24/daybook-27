import { useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { EVENT_ICON, EventLine } from './DayAgenda';
import type { Layer } from './marks';
import { createNew, edit } from '../capture/capture';
import { StudyRow } from '../today/Agenda';
import { TaskRow } from '../today/TaskRow';
import { finishStudy, setTaskDone } from '../../logic/actions';
import { studyName } from '../../logic/placement';
import type { Diary } from '../../logic/diary';
import { patch, useSettings } from '../../data/store';
import { CATEGORY, SUBJECT } from '../../data/constants';
import { useClock } from '../../lib/clock';
import { clockTime, dayNumber, fromMinutes, inWords, inYear, longDate, toMinutes, weekdayName, type DateKey } from '../../lib/dates';
import { cn, tinted } from '../../ui/cn';
import { Dot, Tick } from '../../ui/forms';
import { toastUndo } from '../../ui/toast';

const HOUR = 46;
interface Block {
  key: string;
  title: string;
  from: number;
  to: number;
  tint: string;
  done: boolean;
  open: () => void;
  tick?: (done: boolean) => void;
  /** Absent when it repeats: moving one day of a series is done from its own menu. */
  move?: (date: DateKey, from: number) => () => void;
  lane: number;
  lanes: number;
}

const shift = (from: number, start: string, end: string | null) => ({ start: fromMinutes(from), end: end ? fromMinutes(Math.min(1439, from + Math.max(15, toMinutes(end) - toMinutes(start)))) : null });

function blocksOf(diary: Diary, date: DateKey, shown: ReadonlySet<Layer>): Block[] {
  const day = diary.day(date);
  const out: Omit<Block, 'lane' | 'lanes'>[] = [];
  for (const t of day.tasks) {
    const { task } = t;
    const layer: Layer = task.category === 'placement' ? 'placement' : task.category === 'health' || task.category === 'exercise' ? 'health' : 'tasks';
    if (!task.start || !shown.has(layer)) continue;
    const from = toMinutes(task.start);
    out.push({
      key: t.key, title: task.title, from, to: task.end ? toMinutes(task.end) : from + 45, tint: CATEGORY[task.category].tint, done: t.done, open: () => edit('task', task), tick: (v) => setTaskDone(t, v),
      move: t.repeats ? undefined : (d, at) => {
        patch('tasks', task.id, { date: d, ...shift(at, task.start!, task.end) });
        return () => void patch('tasks', task.id, { date: task.date, start: task.start, end: task.end });
      },
    });
  }
  if (shown.has('events'))
    for (const e of day.events) {
      if (!e.start) continue;
      const from = toMinutes(e.start);
      out.push({
        key: e.id, title: e.title, from, to: e.end ? toMinutes(e.end) : from + 60, tint: CATEGORY[e.category].tint, done: false, open: () => edit('event', e),
        move: e.repeat || e.endDate ? undefined : (d, at) => {
          patch('calendar_events', e.id, { date: d, ...shift(at, e.start!, e.end) });
          return () => void patch('calendar_events', e.id, { date: e.date, start: e.start, end: e.end });
        },
      });
    }
  if (shown.has('placement'))
    for (const s of day.study) {
      if (!s.start) continue;
      const from = toMinutes(s.start);
      out.push({
        key: s.id, title: studyName(s), from, to: from + s.planned, tint: SUBJECT[s.subject].tint, done: s.done, open: () => (location.hash = '#/placement/planner'),
        tick: (done) => finishStudy(s, done),
        move: (d, at) => {
          patch('placement_study_sessions', s.id, { date: d, start: fromMinutes(at) });
          return () => void patch('placement_study_sessions', s.id, { date: s.date, start: s.start });
        },
      });
    }
  return lanes(out);
}

/** Things at the same time stand side by side. */
function lanes(list: Omit<Block, 'lane' | 'lanes'>[]): Block[] {
  const sorted = list.slice().sort((a, b) => a.from - b.from || b.to - a.to);
  const out: Block[] = [];
  let group: Block[] = [];
  let ends: number[] = [];
  const close = () => {
    for (const b of group) b.lanes = ends.length;
    group = [];
    ends = [];
  };
  for (const item of sorted) {
    const to = Math.min(1440, Math.max(item.to, item.from + 20));
    if (group.length && item.from >= Math.max(...ends)) close();
    let lane = ends.findIndex((e) => e <= item.from);
    if (lane < 0) lane = ends.length;
    ends[lane] = to;
    const b = { ...item, to, lane, lanes: 1 };
    group.push(b);
    out.push(b);
  }
  close();
  return out;
}

export function TimeGrid({ diary, days, selected, shown, onSelect }: { diary: Diary; days: DateKey[]; selected: DateKey; shown: ReadonlySet<Layer>; onSelect: (d: DateKey) => void }) {
  const { timeFormat } = useSettings();
  const time = useClock((c) => c.time);
  const scroller = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const [ghost, setGhost] = useState<{ key: string; day: number; from: number; to: number; title: string; tint: string } | null>(null);
  const columns = useMemo(() => days.map((d) => ({ date: d, blocks: inYear(d) ? blocksOf(diary, d, shown) : [] })), [diary, days, shown]);
  const single = days.length === 1;
  const first = days[0];
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const earliest = Math.min(...columns.flatMap((c) => c.blocks.map((b) => b.from)), days.includes(diary.today) ? Math.max(0, toMinutes(time) - 60) : 480);
    el.scrollTop = Math.max(0, (earliest / 60) * HOUR - 24);
    // only when another week or day is opened, never while someone is reading
    // oxlint-disable-next-line exhaustive-deps
  }, [first]);

  const place = (x: number, y: number) => {
    const box = body.current!.getBoundingClientRect();
    return { day: Math.max(0, Math.min(days.length - 1, Math.floor(((x - box.left) / box.width) * days.length))), minute: ((y - box.top) / HOUR) * 60 };
  };
  const grab = (e: ReactPointerEvent, b: Block, dayIndex: number) => {
    if (!b.move || e.button !== 0 || e.pointerType === 'touch') return;
    const at = place(e.clientX, e.clientY);
    const offset = at.minute - b.from;
    const x0 = e.clientX;
    const y0 = e.clientY;
    let next: { day: number; from: number } | null = null;
    const drag = (ev: PointerEvent) => {
      if (!next && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 5) return;
      const p = place(ev.clientX, ev.clientY);
      const from = Math.max(0, Math.min(1440 - (b.to - b.from), Math.round((p.minute - offset) / 15) * 15));
      const day = inYear(days[p.day]!) ? p.day : dayIndex;
      next = { day, from };
      setGhost({ key: b.key, day, from, to: from + b.to - b.from, title: b.title, tint: b.tint });
    };
    const drop = () => {
      removeEventListener('pointermove', drag);
      removeEventListener('pointerup', drop);
      removeEventListener('pointercancel', drop);
      setGhost(null);
      if (!next) return;
      // the click that follows a drag must not open a form
      const swallow = (ev: MouseEvent) => {
        ev.stopPropagation();
        ev.preventDefault();
      };
      addEventListener('click', swallow, { capture: true, once: true });
      setTimeout(() => removeEventListener('click', swallow, { capture: true }), 60);
      if (next.day === dayIndex && next.from === b.from) return;
      const date = days[next.day]!;
      toastUndo(`Moved to ${inWords(date, diary.today)}, ${clockTime(fromMinutes(next.from), timeFormat)}`, b.move!(date, next.from));
    };
    addEventListener('pointermove', drag);
    addEventListener('pointerup', drop);
    addEventListener('pointercancel', drop);
  };

  const cols = { gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` };
  return (
    <div className={cn(!single && 'max-md:hidden')}>
      <div className="flex">
        <span className="w-14 shrink-0" />
        <div className="grid flex-1 border-b pb-2" style={cols}>
          {days.map((d) => {
            const day = inYear(d) ? diary.day(d) : null;
            const allDay = day && shown.has('events') ? day.events.filter((e) => !e.start) : [];
            const loose = day && shown.has('tasks') ? day.tasks.filter((t) => !t.task.start) : [];
            const today = d === diary.today;
            return (
              <div key={d} className="min-w-0 px-1">
                {!single && (
                  <button type="button" disabled={!day} onClick={() => onSelect(d)} aria-label={longDate(d)} aria-pressed={d === selected} className={cn('flex w-full items-center gap-1.5 rounded-lg px-1 py-1 transition hover:bg-well disabled:opacity-35', d === selected && 'bg-well-2')}>
                    <span className={cn('t-figure grid size-7 place-items-center rounded-full text-[0.95rem]', today && 'bg-accent text-on-accent')}>{dayNumber(d)}</span>
                    <span className="t-label">{weekdayName(d, 'short')}</span>
                  </button>
                )}
                {allDay.map((e) => {
                  const Icon = EVENT_ICON[e.kind];
                  return (
                    <button key={e.id} type="button" onClick={() => edit('event', e)} title={e.title} className="tint mt-1 flex w-full items-center gap-1.5 rounded-md px-1.5 py-0.5 text-left text-[0.76rem]" style={tinted(CATEGORY[e.category].tint)}>
                      {Icon && <Icon size={11} strokeWidth={2} className="shrink-0" aria-hidden />}
                      <span className={cn('truncate', e.done && 'line-through opacity-60')}>{e.title}</span>
                    </button>
                  );
                })}
                {loose.length > 0 && !single && (
                  <button type="button" onClick={() => onSelect(d)} className="mt-1 w-full truncate rounded-md px-1.5 text-left text-[0.74rem] text-ink-3 hover:text-ink">
                    {loose.length} {loose.length === 1 ? 'task' : 'tasks'}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
      <div ref={scroller} className="thin-bar relative max-h-[min(64vh,44rem)] overflow-y-auto overscroll-contain">
        <div className="flex" style={{ height: HOUR * 24 }}>
          <div className="relative w-14 shrink-0" aria-hidden>
            {Array.from({ length: 23 }, (_, h) => (
              <span key={h} className="t-figure absolute right-2.5 -translate-y-1/2 text-[0.7rem] whitespace-nowrap text-ink-3" style={{ top: (h + 1) * HOUR }}>
                {timeFormat === '24h' ? `${String(h + 1).padStart(2, '0')}:00` : `${(h + 1) % 12 || 12} ${h + 1 < 12 ? 'AM' : 'PM'}`}
              </span>
            ))}
          </div>
          <div
            ref={body}
            className="relative grid flex-1 cursor-cell"
            style={{ ...cols, backgroundImage: 'linear-gradient(var(--line) 1px, transparent 1px)', backgroundSize: `100% ${HOUR}px` }}
            onClick={(e) => {
              if (e.target !== e.currentTarget && !(e.target as HTMLElement).dataset.column) return;
              const p = place(e.clientX, e.clientY);
              const from = Math.min(1380, Math.floor(p.minute / 30) * 30);
              const date = days[p.day]!;
              if (inYear(date)) createNew('event', { date, start: fromMinutes(from), end: fromMinutes(from + 60) });
            }}
          >
            {columns.map((c, i) => (
              <div key={c.date} data-column className={cn('relative border-l first:border-l-0', !inYear(c.date) && 'bg-well opacity-50')}>
                {c.blocks.map((b) => {
                  const height = ((b.to - b.from) / 60) * HOUR - 2;
                  return (
                    <div
                      key={b.key}
                      onPointerDown={(e) => grab(e, b, i)}
                      className={cn('tint absolute z-[1] flex gap-1.5 overflow-hidden rounded-[7px] border border-l-[3px] border-transparent bg-solid px-1.5 transition-[box-shadow,opacity] hover:shadow-[0_6px_16px_-6px_var(--shade)]', b.move ? 'cursor-grab' : 'cursor-pointer', b.done && 'opacity-60', ghost?.key === b.key && 'opacity-30', height < 30 ? 'items-center' : 'pt-1')}
                      style={tinted(b.tint, { top: (b.from / 60) * HOUR + 1, height, left: `calc(${(b.lane / b.lanes) * 100}% + 2px)`, width: `calc(${100 / b.lanes}% - 4px)`, borderLeftColor: `var(--${b.tint})`, background: `color-mix(in oklab, var(--${b.tint}) 20%, var(--solid))` })}
                    >
                      {b.tick && (
                        <span className="mt-px shrink-0" onPointerDown={(e) => e.stopPropagation()}>
                          <Tick checked={b.done} onChange={b.tick} label={`${b.done ? 'Reopen' : 'Complete'} ${b.title}`} size={14} tint={b.tint} />
                        </span>
                      )}
                      <button type="button" onClick={b.open} className="min-w-0 flex-1 cursor-[inherit] self-stretch text-left leading-tight">
                        <span className={cn('text-[0.79rem]', height < 40 ? 'block truncate' : 'overflow-hidden break-words hyphens-auto', b.done && 'line-through')} style={height < 40 ? undefined : { display: '-webkit-box', WebkitBoxOrient: 'vertical', WebkitLineClamp: Math.max(1, Math.floor((height - 24) / 16)) }}>
                          {b.title}
                        </span>
                        {height > 42 && <span className="block truncate font-mono text-[0.68rem] text-ink-2">{clockTime(fromMinutes(b.from), timeFormat)}</span>}
                      </button>
                    </div>
                  );
                })}
                {c.date === diary.today && (
                  <span className="pointer-events-none absolute inset-x-0 z-[2] flex items-center" style={{ top: (toMinutes(time) / 60) * HOUR }} aria-hidden>
                    <span className="-ml-1 size-2 rounded-full bg-accent" />
                    <span className="h-px flex-1 bg-accent" />
                  </span>
                )}
              </div>
            ))}
            {ghost && (
              <div className="pointer-events-none absolute z-[3] rounded-[7px] border-[1.5px] border-dashed px-2 pt-1 text-[0.79rem]" style={{ top: (ghost.from / 60) * HOUR, height: ((ghost.to - ghost.from) / 60) * HOUR, left: `${(ghost.day / days.length) * 100}%`, width: `${100 / days.length}%`, borderColor: `var(--${ghost.tint})`, background: `color-mix(in oklab, var(--${ghost.tint}) 24%, var(--solid))` }}>
                <span className="font-mono text-[0.72rem]">{clockTime(fromMinutes(ghost.from), timeFormat)}</span> {ghost.title}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/** A week on a phone: seven short lists, since seven columns would be too thin to read. */
export function WeekList({ diary, days, shown, selected, onSelect }: { diary: Diary; days: DateKey[]; shown: ReadonlySet<Layer>; selected: DateKey; onSelect: (d: DateKey) => void }) {
  return (
    <ol className="divide-y md:hidden">
      {days.filter(inYear).map((d) => {
        const day = diary.day(d);
        const events = shown.has('events') ? day.events : [];
        const tasks = day.tasks.filter((t) => shown.has(t.task.category === 'placement' ? 'placement' : t.task.category === 'health' || t.task.category === 'exercise' ? 'health' : 'tasks'));
        // whole days first, then by the clock, then whatever has no hour
        const lines = [
          ...events.map((e) => ({ at: e.start ?? '', line: <EventLine key={e.id} event={e} date={d} /> })),
          ...tasks.map((t) => ({ at: t.task.start ?? '~', line: <TaskRow key={t.key} item={t} compact /> })),
          ...(shown.has('placement') ? day.study : []).map((s) => ({ at: s.start ?? '~', line: <StudyRow key={s.id} study={s} /> })),
        ].sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
        return (
          <li key={d} className="flex gap-3 py-3">
            <button type="button" onClick={() => onSelect(d)} aria-label={longDate(d)} aria-pressed={d === selected} className="w-11 shrink-0 self-start text-center">
              <span className="t-note block">{weekdayName(d, 'short')}</span>
              <span className={cn('t-figure mx-auto mt-0.5 grid size-9 place-items-center rounded-full text-[1.05rem]', d === diary.today ? 'bg-accent text-on-accent' : d === selected && 'bg-well-2')}>{dayNumber(d)}</span>
            </button>
            <div className="min-w-0 flex-1 pt-1">
              {lines.length ? <ul>{lines.map((l) => l.line)}</ul> : <p className="t-note flex items-center gap-2 pt-1.5"><Dot tint="stone" className="opacity-50" /> Open</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
