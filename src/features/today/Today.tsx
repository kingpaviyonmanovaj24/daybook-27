import { ArrowLeft, ArrowRight, ChevronRight } from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { Agenda } from './Agenda';
import { Morning } from './Morning';
import { ComingUp, HabitsToday, Highlight, MonthPrompt, MonthReady, MoodToday, SleepPrompt, WaterToday, WritingToday } from './SidePanels';
import { openJourney } from '../journey/state';
import { showMode, useLook } from '../../scene/look';
import { useDiary, type Day, type Diary } from '../../logic/diary';
import { countStatuses } from '../../logic/tasks';
import { dayJourney, STAGES, yearJourney } from '../../logic/journey';
import { clearRehearsal, rehearsal } from '../../logic/actions';
import { useClock } from '../../lib/clock';
import { addDays, clockTime, dayOfYear, DAYS_IN_YEAR, daysAway, daysLeft, duration, FIRST_DAY, fullDate, inYear, isDateKey, LAST_DAY, longDate, minutesBetween, stamp, type DateKey } from '../../lib/dates';
import { MOOD, PHASE } from '../../data/constants';
import { lineFor } from '../../data/quotes';
import { useSettings } from '../../data/store';
import { MoodFace } from '../health/forms';
import { Button, IconButton } from '../../ui/button';
import { cn, step } from '../../ui/cn';
import { Bar, Count, Ring } from '../../ui/display';
import { Segmented } from '../../ui/forms';

/** The page the diary opens at. With a date in the address it becomes that day's planner. */
export default function Today() {
  const { date: param } = useParams();
  const diary = useDiary();
  const now = useClock((c) => c.phase);
  const date: DateKey = param && isDateKey(param) && inYear(param) ? param : diary.today;
  const isToday = date === diary.today;
  const day = diary.day(date);
  useEffect(() => {
    document.title = isToday ? 'Today \u00b7 DAYBOOK 2027' : `${fullDate(date)} \u00b7 DAYBOOK 2027`;
  }, [isToday, date]);

  // the page rearranges itself through the day: plan in the morning, reflect at night
  const late = now === 'evening' || now === 'night' || now === 'midnight';
  const early = now === 'dawn' || now === 'morning';
  const writing = <WritingToday day={day} late={late && isToday} />;
  return (
    <>
      <Hero date={date} isToday={isToday} diary={diary} />
      <Overview day={day} diary={diary} />
      {isToday && <Morning diary={diary} />}
      <div className="mt-5 grid items-start gap-5 md:grid-cols-2 xl:grid-cols-[minmax(0,1.38fr)_minmax(0,1fr)] [&>*]:min-w-0">
        <div className="grid gap-5 md:max-xl:contents">
          <div className="min-w-0 md:max-xl:col-span-2">
            <Agenda day={day} isToday={isToday} diary={diary} />
          </div>
          <div className="grid min-w-0 gap-5">
            <HabitsToday day={day} />
            <ComingUp diary={diary} from={date} />
          </div>
        </div>
        <div className="grid gap-5">
          {isToday && early && !day.sleep && <SleepPrompt />}
          {late && writing}
          {isToday && <MonthReady diary={diary} />}
          {isToday && <MonthPrompt diary={diary} />}
          <Highlight day={day} />
          <WaterToday day={day} />
          <MoodToday day={day} />
          {!late && writing}
        </div>
      </div>
    </>
  );
}

function greet(text: string, name: string) {
  const who = name.trim().split(/\s+/)[0];
  if (!who) return text;
  const at = text.indexOf('.');
  return `${text.slice(0, at)}, ${who}${text.slice(at)}`;
}

function Hero({ date, isToday, diary }: { date: DateKey; isToday: boolean; diary: Diary }) {
  const phase = useLook((l) => l.phase);
  const mode = useLook((l) => l.mode);
  const { name, timeFormat } = useSettings();
  const time = useClock((c) => c.time);
  const go = useNavigate();
  const n = dayOfYear(date);
  const journey = useMemo(() => (mode === 'day' ? dayJourney(diary, diary.today) : yearJourney(diary)), [diary, mode]);
  const left = daysLeft(date);
  return (
    <section className="relative flex min-h-[var(--hero-h)] flex-col pb-5 text-sky-ink" aria-label={isToday ? 'Today' : longDate(date)}>
      {/* the mountain itself is the button */}
      <button type="button" onClick={() => openJourney(mode)} aria-label={`Open the ${mode === 'day' ? 'day\u2019s' : 'year\u2019s'} journey, ${journey.percent} percent`} className="absolute inset-y-0 right-0 w-[56%] rounded-[24px] focus-visible:outline-offset-[-6px] max-sm:top-52 max-sm:w-full" />
      <div className="pointer-events-none relative max-w-[35rem] pt-16 sm:pt-20 lg:pt-[4.4rem] [&_a]:pointer-events-auto [&_button]:pointer-events-auto">
        <Season />
        <p className="rise flex flex-wrap items-baseline gap-x-4 text-[1rem]">
          <span>{longDate(date)}</span>
          {isToday && <span className="t-figure text-[0.95rem] text-sky-ink-2">{clockTime(time, timeFormat)}</span>}
        </p>
        <h1 className="t-display rise mt-3" style={step(1)}>
          {isToday ? greet(PHASE[phase].greeting, name) : fullDate(date)}
        </h1>
        <p className="rise mt-4 text-[1rem] text-sky-ink-2" style={step(2)}>
          Day {n} of {DAYS_IN_YEAR}. {isToday ? (left === 0 ? 'The last page of the year.' : `${left} ${left === 1 ? 'day remains' : 'days remain'}.`) : `This page is ${daysAway(date, diary.today)}.`}
        </p>
        {isToday ? (
          <p className="rise mt-4 max-w-[27rem] font-serif text-[1.12rem] leading-relaxed italic" style={step(3)}>
            {lineFor(n)}
          </p>
        ) : (
          <div className="rise mt-5 flex items-center gap-2" style={step(3)}>
            <IconButton icon={ArrowLeft} label="The day before" variant="soft" size="md" disabled={date <= FIRST_DAY} onClick={() => go(`/today/${addDays(date, -1)}`)} className="glass !rounded-control" />
            <IconButton icon={ArrowRight} label="The day after" variant="soft" size="md" disabled={date >= LAST_DAY} onClick={() => go(`/today/${addDays(date, 1)}`)} className="glass !rounded-control" />
            <Link to="/today" className="glass inline-flex h-10 items-center !rounded-control px-4 text-[0.9rem] text-ink">
              Back to today
            </Link>
          </div>
        )}
      </div>
      <div className="flex-1 max-sm:min-h-64" />
      <div className="rise relative mt-6 flex justify-end" style={step(4)}>
        <div className="glass flex w-full items-center gap-4 rounded-[18px] py-2.5 pr-2.5 pl-4 text-ink sm:w-auto">
          <button type="button" onClick={() => openJourney(mode)} className="flex min-w-0 flex-1 items-center gap-4 rounded-lg text-left">
            <span className="t-figure text-[1.7rem] leading-none">
              <Count value={journey.percent} />
              <span className="text-[1rem] text-ink-3">%</span>
            </span>
            <span className="min-w-0 leading-tight">
              <span className="block text-[0.95rem] leading-tight font-medium sm:truncate">{journey.empty ? (mode === 'day' ? 'No steps planned yet' : 'No goals set yet') : STAGES[journey.stage].name}</span>
              <span className="t-note block sm:truncate">
                {journey.empty ? (mode === 'day' ? 'Add a task or a habit to set today\u2019s climb' : 'Goals build the year\u2019s mountain') : `${journey.done.length} of ${journey.waypoints.length} ${mode === 'day' ? 'steps today' : 'milestones reached'}`}
              </span>
            </span>
            <ChevronRight size={16} className="shrink-0 text-ink-3 max-sm:hidden" aria-hidden />
          </button>
          <Segmented value={mode} onChange={(m) => void showMode(m)} label="Which mountain" size="sm" options={[{ id: 'day', label: 'Today' }, { id: 'year', label: '2027' }]} />
        </div>
      </div>
    </section>
  );
}

/** The edges of the year: the evening before it, a tidy-up on the first day, and the time after it. */
function Season() {
  const season = useClock((c) => c.season);
  const now = useClock((c) => c.stamp);
  const [kept, setKept] = useState(() => localStorage.getItem('daybook:rehearsal') === 'kept');
  const diary = useDiary();
  const practice = useMemo(() => (season === 'during' && !kept && diary.today <= addDays(FIRST_DAY, 6) ? rehearsal() : []), [season, kept, diary]);
  const box = 'rise mb-5 inline-block max-w-md rounded-[14px] border border-edge bg-solid/70 px-4 py-3 text-[0.9rem] leading-relaxed text-ink backdrop-blur-md';
  if (season === 'before') {
    const left = minutesBetween(now, stamp(FIRST_DAY, '00:00'));
    const wait = left >= 2880 ? `in ${Math.floor(left / 1440)} days` : `in ${duration(left)}`;
    return (
      <p className={box}>
        2027 begins {wait}. You are looking at its first page, so plan it now and it will be waiting.
      </p>
    );
  }
  if (season === 'after') return <p className={box}>The year is written. The diary stays open at its last page, and every day is still here to read.</p>;
  if (!practice.length) return null;
  return (
    <div className={box}>
      <p>You tried a few things out before the year began. Clear those practice logs? Your plans, habits and goals stay.</p>
      <div className="mt-2.5 flex gap-2">
        <Button size="sm" variant="primary" onClick={() => clearRehearsal()}>
          Clear them
        </Button>
        <Button
          size="sm"
          onClick={() => {
            localStorage.setItem('daybook:rehearsal', 'kept');
            setKept(true);
          }}
        >
          Keep them
        </Button>
      </div>
    </div>
  );
}

/** The day at a glance, read left to right like a row of instruments. */
function Overview({ day, diary }: { day: Day; diary: Diary }) {
  const s = diary.settings;
  const year = useMemo(() => yearJourney(diary), [diary]);
  const total = day.tasks.length;
  const now = useClock((c) => c.stamp);
  const n = countStatuses(day.tasks, now);
  const left = [n.overdue > 0 && `${n.overdue} overdue`, n.pending > 0 && `${n.pending} pending`, n.skipped > 0 && `${n.skipped} skipped`].filter(Boolean).join(', ');
  const cell = 'group relative flex min-w-0 flex-col justify-between gap-2.5 px-4 py-4 transition-colors hover:bg-well sm:px-5';
  const big = 't-figure text-[1.42rem] leading-none whitespace-nowrap';
  const none = 'truncate text-[0.98rem] leading-[1.42rem] text-ink-3';
  return (
    <section aria-label="The day at a glance" className="glass rise grid grid-cols-2 overflow-hidden sm:grid-cols-4 xl:grid-cols-[1.5fr_repeat(6,1fr)] [&>*]:border-r [&>*]:border-b xl:[&>*]:border-b-0 [&>*:last-child]:border-r-0" style={step(2)}>
      <a href="#agenda" onClick={(e) => { e.preventDefault(); document.getElementById('agenda')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }} className={cn(cell, 'col-span-2 !flex-row items-center !justify-start gap-4 xl:col-span-1')}>
        <Ring value={total ? day.tasksDone / total : 0} size={58} label="Tasks completed today">
          <span className="t-figure text-[0.92rem]">
            <Count value={total ? Math.round((day.tasksDone / total) * 100) : 0} />%
          </span>
        </Ring>
        <span className="min-w-0">
          <span className="t-label block">Tasks</span>
          <span className={cn(big, 'mt-1 block')}>
            {day.tasksDone}
            <span className="text-ink-3">/{total}</span>
          </span>
          <span className="t-note mt-1 block">{total ? left || 'All done' : 'None planned'}</span>
        </span>
      </a>
      <Cell to="/habits" label="Habits" className={cell} bar={day.habitsDue ? day.habitsDone / day.habitsDue : 0}>
        <span className={big}>
          {day.habitsDone}
          <span className="text-ink-3">/{day.habitsDue}</span>
        </span>
      </Cell>
      <Cell to="/health/water" label="Water" className={cell} bar={s.waterTarget ? day.water / s.waterTarget : 0} tint="blue">
        <span className={big}>
          <Count value={day.water} />
          <span className="ml-1 text-[0.8rem] text-ink-3">ml</span>
        </span>
      </Cell>
      <Cell to="/health/sleep" label="Sleep" className={cell} bar={day.sleep ? day.sleep.minutes / s.sleepTarget : 0} tint="stone">
        {day.sleep ? <span className={big}>{duration(day.sleep.minutes)}</span> : <span className={none}>Not logged</span>}
      </Cell>
      <Cell to="/focus/timer" label="Focus" className={cell} bar={day.focusMinutes / s.focusTarget} tint="amber">
        <span className={big}>{duration(day.focusMinutes)}</span>
      </Cell>
      <Cell to="/health/mood" label="Mood" className={cell}>
        {day.mood ? (
          <span className="flex items-center gap-2">
            <MoodFace mood={day.mood.mood} size={25} />
            <span className="truncate text-[0.98rem]">{MOOD[day.mood.mood].label}</span>
          </span>
        ) : (
          <span className={none}>Not yet</span>
        )}
      </Cell>
      <Cell to="/goals" label="Goals, 2027" className={cell} bar={year.progress} tint="sage">
        <span className={big}>
          <Count value={year.percent} />
          <span className="text-ink-3">%</span>
        </span>
      </Cell>
    </section>
  );
}

function Cell({ to, label, className, bar, tint, children }: { to: string; label: string; className: string; bar?: number; tint?: string; children: ReactNode }) {
  return (
    <Link to={to} className={className}>
      <span className="t-label">{label}</span>
      {children}
      {bar === undefined ? <span className="h-1" /> : <Bar value={bar} tint={tint} label={label} />}
    </Link>
  );
}
