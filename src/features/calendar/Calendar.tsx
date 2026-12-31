import { CalendarPlus, ChevronLeft, ChevronRight, Flag } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { createNew } from '../capture/capture';
import { DayAgenda } from './DayAgenda';
import { LAYERS, type Layer } from './marks';
import { MonthView } from './MonthView';
import { TimeGrid, WeekList } from './TimeGrid';
import { YearView } from './YearView';
import { setEventDone } from '../../logic/actions';
import { rows } from '../../data/store';
import { useDiary, type Diary } from '../../logic/diary';
import { addDays, addMonths, clampToYear, dayNumber, daysAway, daysInMonth, fullDate, inYear, isDateKey, mediumDate, monthName, monthOf, MONTHS, plainDate, weekNumber, weekOf, YEAR, type DateKey } from '../../lib/dates';
import { Button, IconButton } from '../../ui/button';
import { cn, tintVar } from '../../ui/cn';
import { Fold, PageHeader, Panel, Tray } from '../../ui/display';
import { Segmented, Tick } from '../../ui/forms';
import { useMedia, usePhone } from '../../ui/useMedia';

type View = 'year' | 'month' | 'week' | 'day';
const VIEWS: { id: View; label: string }[] = [
  { id: 'year', label: 'Year' },
  { id: 'month', label: 'Month' },
  { id: 'week', label: 'Week' },
  { id: 'day', label: 'Day' },
];
/** What can be done here, for the hand that is holding it. */
function help(view: View, phone: boolean, touch: boolean): string {
  if (view === 'year') return 'Every date of the year. Choose one to see it in full.';
  if (view === 'month') return 'Choose a date to see it in full, and again to open its planner.';
  if (view === 'week' && phone) return 'Choose a date to see it in full.';
  return touch ? 'Tap an empty hour to add an event, or something to change it.' : 'Drag something to move it. Click an empty hour to add an event.';
}
const KEY = 'daybook:calendar-layers';
const remembered = (): Layer[] => {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Layer[] | null;
    return saved?.length ? saved.filter((l) => LAYERS.some((x) => x.id === l)) : LAYERS.map((l) => l.id);
  } catch {
    return LAYERS.map((l) => l.id);
  }
};

export default function Calendar() {
  const diary = useDiary();
  const go = useNavigate();
  const phone = usePhone();
  const touch = useMedia('(pointer: coarse)');
  const [params, setParams] = useSearchParams();
  const asked = params.get('view');
  const view: View = VIEWS.some((v) => v.id === asked) ? (asked as View) : 'month';
  const at = params.get('date');
  const date: DateKey = isDateKey(at) && inYear(at) ? at : diary.today;
  const month = monthOf(date);
  const [layers, setLayers] = useState<Layer[]>(remembered);
  const shown = useMemo(() => new Set(layers), [layers]);
  const week = useMemo(() => weekOf(date, diary.settings.weekStart), [date, diary.settings.weekStart]);
  const single = useMemo(() => [date], [date]);
  useEffect(() => {
    document.title = 'Calendar \u00b7 DAYBOOK 2027';
  }, []);
  useEffect(() => localStorage.setItem(KEY, JSON.stringify(layers)), [layers]);

  const set = (next: { view?: View; date?: DateKey }, replace = true) => setParams({ view: next.view ?? view, date: next.date ?? date }, { replace });
  const select = (d: DateKey) => set({ date: d });
  const step = (n: number): DateKey | null => {
    if (view === 'year') return null;
    if (view === 'month') {
      const m = addMonths(month, n);
      return MONTHS.includes(m) ? `${m}-${String(Math.min(dayNumber(date), daysInMonth(m))).padStart(2, '0')}` : null;
    }
    const d = addDays(date, view === 'week' ? 7 * n : n);
    return inYear(d) ? d : view === 'week' && inYear(clampToYear(d)) && clampToYear(d) !== date && !week.includes(clampToYear(d)) ? clampToYear(d) : null;
  };
  // new pages slide in from the side they come from
  const before = useRef(date);
  const from = date < before.current ? -1 : 1;
  useEffect(() => void (before.current = date), [date]);
  const inside = week.filter(inYear);
  const title =
    view === 'year' ? YEAR
    : view === 'month' ? <>{monthName(month)} <span className="opacity-60">{YEAR}</span></>
    : view === 'week' ? <>{plainDate(inside[0]!)} to {monthOf(inside[0]!) === monthOf(inside.at(-1)!) ? dayNumber(inside.at(-1)!) : plainDate(inside.at(-1)!)}</>
    : fullDate(date);
  const page = view === 'year' ? 'year' : view === 'month' ? month : view === 'week' ? week[0]! : date;

  return (
    <>
      <PageHeader title={title} lead={`${view === 'week' ? `Week ${weekNumber(date, diary.settings.weekStart)}. ` : ''}${help(view, phone, touch)}`}>
        <Tray label="Move through the calendar">
          <IconButton icon={ChevronLeft} label={`Previous ${view}`} disabled={!step(-1)} onClick={() => select(step(-1)!)} />
          <Button size="sm" variant="ghost" onClick={() => select(diary.today)}>
            Today
          </Button>
          <IconButton icon={ChevronRight} label={`Next ${view}`} disabled={!step(1)} onClick={() => select(step(1)!)} />
        </Tray>
        <Tray>
          <Segmented size="sm" value={view} onChange={(v) => set({ view: v }, false)} options={VIEWS} label="View" className="!bg-transparent !p-0" />
        </Tray>
        <Button variant="primary" icon={CalendarPlus} onClick={() => createNew('event', { date })}>
          New event
        </Button>
      </PageHeader>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_23rem] [&>*]:min-w-0">
        <Panel i={1} className="!pt-4">
          <Layers layers={layers} onChange={setLayers} />
          <div className="overflow-hidden">
            <motion.div key={page} initial={{ opacity: 0, x: from * 26 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}>
              {view === 'year' && <YearView diary={diary} selected={date} shown={shown} onSelect={select} onMonth={(m) => set({ view: 'month', date: m === month ? date : `${m}-01` }, false)} />}
              {view === 'month' && <MonthView diary={diary} month={month} selected={date} shown={shown} onSelect={select} onOpen={(d) => go(`/today/${d}`)} />}
              {view === 'week' && (
                <>
                  <TimeGrid diary={diary} days={week} selected={date} shown={shown} onSelect={select} />
                  <WeekList diary={diary} days={week} selected={date} shown={shown} onSelect={select} />
                </>
              )}
              {view === 'day' && <TimeGrid diary={diary} days={single} selected={date} shown={shown} onSelect={select} />}
            </motion.div>
          </div>
          {(view === 'month' || view === 'year') && (
            <p className="t-note mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 border-t pt-3">
              {view === 'month' && (
                <>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="size-2 rounded-full bg-ink-3" /> settled
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="size-2 rounded-full ring-[1.6px] ring-ink-3 ring-inset" /> still open
                  </span>
                </>
              )}
              <span className="inline-flex items-center gap-1.5">
                <span className="size-3.5 rounded-full ring-[1.5px] ring-sage ring-inset" /> everything that day was done
              </span>
            </p>
          )}
        </Panel>
        <div className="grid items-start gap-5 md:grid-cols-2 xl:grid-cols-1">
          <DayAgenda diary={diary} date={date} shown={shown} />
          <Deadlines diary={diary} />
        </div>
      </div>
    </>
  );
}

/** Doubles as the key to the colours. */
function Layers({ layers, onChange }: { layers: Layer[]; onChange: (l: Layer[]) => void }) {
  return (
    <div role="group" aria-label="Show on the calendar" className="no-bar -mx-1 mb-3 flex gap-0.5 overflow-x-auto pb-1">
      {LAYERS.map((l) => {
        const on = layers.includes(l.id);
        return (
          <button key={l.id} type="button" aria-pressed={on} onClick={() => onChange(on ? layers.filter((x) => x !== l.id) : [...layers, l.id])} className={cn('flex h-8 shrink-0 items-center gap-2 rounded-full px-3 text-[0.84rem] transition hover:bg-well', on ? 'text-ink' : 'text-ink-3')}>
            <span className="size-2.5 rounded-full transition" style={{ background: on ? tintVar(l.tint) : 'transparent', boxShadow: `inset 0 0 0 1.5px ${tintVar(l.tint)}`, opacity: on ? 1 : 0.55 }} />
            {l.label}
          </button>
        );
      })}
      {layers.length < LAYERS.length && (
        <button type="button" onClick={() => onChange(LAYERS.map((l) => l.id))} className="h-8 shrink-0 rounded-full px-3 text-[0.84rem] text-ink-2 underline decoration-line underline-offset-4 hover:text-ink">
          Show all
        </button>
      )}
    </div>
  );
}

interface Due {
  id: string;
  title: string;
  date: DateKey;
  detail: string;
  to: string;
  done?: (v: boolean) => void;
}
/** What has to be finished by a date: deadlines, goals and their milestones. */
function Deadlines({ diary }: { diary: Diary }) {
  const list = useMemo(() => {
    const { t } = diary;
    const out: Due[] = [];
    for (const e of rows<'calendar_events'>(t.calendar_events)) if (e.kind === 'deadline' && !e.done) out.push({ id: e.id, title: e.title, date: e.date, detail: 'Deadline', to: `/calendar?view=day&date=${e.date}`, done: (done) => setEventDone(e, done) });
    for (const g of rows<'goals'>(t.goals)) if (g.status === 'active') out.push({ id: g.id, title: g.title, date: g.targetDate, detail: 'Goal', to: `/goals/${g.id}` });
    for (const m of rows<'goal_milestones'>(t.goal_milestones)) if (!m.done && m.dueDate && t.goals[m.goalId]?.status === 'active') out.push({ id: m.id, title: m.title, date: m.dueDate, detail: 'Milestone', to: `/goals/${m.goalId}` });
    return out.sort((a, b) => (a.date < b.date ? -1 : 1));
  }, [diary]);
  const line = (d: Due) => {
    const late = d.date < diary.today;
    return (
      <li key={d.id} className="flex items-start gap-3 py-2">
        {d.done ? (
          <span className="mt-px">
            <Tick checked={false} onChange={d.done} label={`Complete ${d.title}`} size={20} />
          </span>
        ) : (
          <Flag size={16} strokeWidth={1.7} className="mt-1 ml-0.5 shrink-0 text-ink-3" aria-hidden />
        )}
        <Link to={d.to} className="min-w-0 flex-1 rounded-md transition hover:text-accent">
          {d.title}
          <span className="t-note block">
            {d.detail}, {mediumDate(d.date)}
          </span>
        </Link>
        <span className={cn('t-note mt-1 shrink-0 whitespace-nowrap', late && 'text-ink')}>{late ? daysAway(d.date, diary.today).replace('ago', 'past') : daysAway(d.date, diary.today)}</span>
      </li>
    );
  };
  return (
    <Panel
      i={3}
      title="Deadlines"
      actions={
        <Button size="sm" variant="ghost" onClick={() => createNew('event', { kind: 'deadline', date: diary.today })}>
          Add
        </Button>
      }
    >
      {list.length ? (
        <>
          <ul className="-my-2">{list.slice(0, 5).map(line)}</ul>
          {list.length > 5 && (
            <div className="mt-3">
              <Fold summary={`${list.length - 5} later in the year`}>
                <ul>{list.slice(5).map(line)}</ul>
              </Fold>
            </div>
          )}
        </>
      ) : (
        <p className="t-label">Nothing is due. Deadlines, goal targets and milestone dates gather here.</p>
      )}
    </Panel>
  );
}
