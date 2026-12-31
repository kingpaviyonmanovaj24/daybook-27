import { ArrowRight, Flag } from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, Navigate, useParams, useSearchParams } from 'react-router';
import { DayStrip } from './DayStrip';
import { SleepWeek } from '../health/SleepWeek';
import { Legend } from '../year/YearInColor';
import { YearDots } from '../year/YearDots';
import { useDiary, type Diary } from '../../logic/diary';
import { steadiness, summarise, type Period } from '../../logic/insights';
import { yearJourney } from '../../logic/journey';
import { healthValue, lensValue, LENSES, scoreDay, type Lens } from '../../logic/score';
import { byMonth, goalsDuring, goalsTouched, MEASURES, weeksOfMonth, type Measure } from '../../logic/tracking';
import { yearStats } from '../../logic/year';
import { addDays, addMonths, dayNumber, duration, FIRST_DAY, fullDate, hours, inYear, isDateKey, LAST_DAY, longDate, monthDays, monthName, monthOf, MONTHS, shortDate, weekdayName, weekOf, YEAR_DAYS, type DateKey } from '../../lib/dates';
import { BarFigure, LineFigure, Shares } from '../../ui/charts';
import { PeriodNav } from '../../ui/dates';
import { Bar, Empty, Fact, Facts, Fold, MoreLink, PageHeader, Panel, TabLinks } from '../../ui/display';
import { Segmented } from '../../ui/forms';

const TABS = [
  { to: '/tracking/daily', label: 'Daily' },
  { to: '/tracking/weekly', label: 'Weekly' },
  { to: '/tracking/monthly', label: 'Monthly' },
  { to: '/tracking/yearly', label: 'Yearly' },
];
const ABOUT = {
  daily: { title: 'One day', lead: 'When things happened, and how much of the plan became real.' },
  weekly: { title: 'One week', lead: 'Rhythm matters more than any single day.' },
  monthly: { title: 'One month', lead: 'Long enough for a habit to show.' },
  yearly: { title: 'The whole year', lead: 'Everything recorded so far, in one place.' },
} as const;
type Span = keyof typeof ABOUT;

export default function Tracking() {
  const { span } = useParams();
  const [params, setParams] = useSearchParams();
  const diary = useDiary();
  const known = span && span in ABOUT ? (span as Span) : null;
  useEffect(() => {
    document.title = 'Tracking \u00b7 DAYBOOK 2027';
  }, []);
  if (!known) return <Navigate to="/tracking/daily" replace />;
  const asked = params.get('date');
  const at = isDateKey(asked) && inYear(asked) && asked <= diary.today ? asked : diary.today;
  const go = (d: DateKey) => setParams(d === diary.today ? {} : { date: d }, { replace: true, state: { stay: true } });
  return (
    <>
      <PageHeader title={ABOUT[known].title} lead={ABOUT[known].lead}>
        {known !== 'yearly' && (
          <div className="glass rounded-[14px] p-0.5">
            <PeriodNav span={known === 'daily' ? 'day' : known === 'weekly' ? 'week' : 'month'} at={at} onGo={go} />
          </div>
        )}
        <TabLinks items={TABS} label="Length of time" />
      </PageHeader>
      {known === 'daily' && <Daily diary={diary} at={at} />}
      {known === 'weekly' && <Weekly diary={diary} at={at} />}
      {known === 'monthly' && <Monthly diary={diary} at={at} />}
      {known === 'yearly' && <Yearly diary={diary} />}
      <Meanings />
    </>
  );
}

const percent = (v: number | null) => (v === null ? '\u2013' : `${Math.round(v * 100)}%`);
const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
const litres = (n: number) => `${(n / 1000).toFixed(1)} L`;

function Tile({ i, to, title, value, share, tint, explains, children }: { i: number; to: string; title: string; value: ReactNode; share?: number | null; tint?: string; explains: string; children?: ReactNode }) {
  return (
    <Panel i={i} title={title} actions={<MoreLink to={to}>Open</MoreLink>}>
      <p className="t-figure text-[1.9rem] leading-none">{value}</p>
      {share !== undefined && <Bar value={share ?? 0} tint={tint} label={title} className="mt-4" />}
      {children}
      <p className="t-note mt-3.5">{explains}</p>
    </Panel>
  );
}

function Daily({ diary, at }: { diary: Diary; at: DateKey }) {
  const s = diary.settings;
  const day = diary.day(at);
  const goals = goalsTouched(diary, at);
  const score = scoreDay(day, s);
  const health = healthValue(day, s);
  const words = day.entries.reduce((n, e) => n + e.words, 0);
  const bits = [day.sleep && `${duration(day.sleep.minutes)} of sleep`, day.water > 0 && `${litres(day.water)} of water`, day.moveMinutes > 0 && `${duration(day.moveMinutes)} moving`].filter(Boolean);
  return (
    <>
      <Panel i={1} title={at === diary.today ? 'Today, hour by hour' : longDate(at)} note="Each mark is something you recorded. Point at one to read it.">
        <DayStrip diary={diary} date={at} />
      </Panel>
      <div className="mt-5 grid items-start gap-5 md:grid-cols-2 xl:grid-cols-3 [&>*]:min-w-0">
        <Tile i={2} to={`/calendar?view=day&date=${at}`} title="Tasks" value={`${day.tasksDone} of ${day.tasks.length}`} share={day.tasks.length ? day.tasksDone / day.tasks.length : 0} tint="sage" explains="Tasks finished, out of those planned for this day." />
        <Tile i={3} to="/habits" title="Habits" value={`${day.habitsDone} of ${day.habitsDue}`} share={day.habitsDue ? day.habitsDone / day.habitsDue : 0} tint="sage" explains="Habits kept, out of those due on this day. Skipped and paused habits are not held against you." />
        <Tile i={4} to="/health" title="Health" value={percent(health)} share={health} tint="blue" explains="How close the day came to your own targets, averaged over what you logged.">
          {bits.length > 0 && <p className="t-label mt-3">{bits.join(', ')}</p>}
        </Tile>
        <Tile i={5} to="/focus/timer" title="Focus" value={duration(Math.round(day.focusMinutes))} share={day.focusMinutes / s.focusTarget} tint="amber" explains={`Timed focus against your daily aim of ${duration(s.focusTarget)}.`} />
        <Tile i={6} to={day.entries.length ? `/journal/${day.entries.at(-1)!.id}` : '/journal'} title="Journal" value={day.entries.length ? plural(words, 'word') : <span className="font-serif text-[1.35rem] tracking-normal">{at === diary.today ? 'Not yet' : 'Nothing'}</span>} explains={day.entries.length ? `Across ${plural(day.entries.length, 'page')} written for this day.` : at === diary.today ? 'One line is enough for it to count.' : 'No page was written for this day.'} />
        <Panel i={7} title="Goals worked on" actions={<MoreLink to="/goals">Open</MoreLink>}>
          {goals.length ? (
            <ul className="space-y-3">
              {goals.map(({ goal, by }) => (
                <li key={goal.id}>
                  <Link to={`/goals/${goal.id}`} className="rounded-md hover:text-accent">
                    {goal.title}
                  </Link>
                  <p className="t-note">{by.slice(0, 3).join(', ')}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="font-serif text-[1.35rem]">{at === diary.today ? 'None yet' : 'None'}</p>
          )}
          <p className="t-note mt-3.5">Goals with a finished task, linked focus or a milestone on this day.</p>
        </Panel>
      </div>
      {day.scored && (
        <Panel i={8} className="mt-5" title={`Activity score, ${score.value} of 100`} note="Each part counts as much as the weight you gave it. Parts without anything planned are left out.">
          <ul className="flex flex-wrap gap-x-9 gap-y-4">
            {score.parts
              .filter((p) => p.inPlay)
              .map((p) => (
                <li key={p.area} className="min-w-28 flex-1">
                  <p className="flex justify-between text-[0.88rem]">
                    <span className="text-ink-2">{p.label}</span>
                    <span className="font-mono text-[0.82rem]">{Math.round(p.value * 100)}%</span>
                  </p>
                  <Bar value={p.value} label={p.label} className="mt-1.5" />
                  <p className="t-note mt-1">weight {p.weight}</p>
                </li>
              ))}
          </ul>
        </Panel>
      )}
    </>
  );
}

const rateOf = (p: Period) => (p.habitsDue ? p.habitsDone / p.habitsDue : null);
/** Tasks and habits together, the way the year counts them. */
const completion = (p: Period) => (p.tasksPlanned + p.habitsDue ? (p.tasksDone + p.habitsDone) / (p.tasksPlanned + p.habitsDue) : null);

function Weekly({ diary, at }: { diary: Diary; at: DateKey }) {
  const s = diary.settings;
  const days = useMemo(() => weekOf(at, s.weekStart).filter(inYear), [at, s.weekStart]);
  const p = useMemo(() => summarise(diary, days), [diary, days]);
  const recent = useMemo(() => {
    // eight weeks up to this one, or as many as the year has had
    const starts = Array.from({ length: 8 }, (_, i) => addDays(weekOf(at, s.weekStart)[0]!, -7 * (7 - i))).filter((d) => addDays(d, 6) >= FIRST_DAY);
    return starts.map((d) => {
      const week = weekOf(d, s.weekStart).filter(inYear);
      const c = completion(summarise(diary, week));
      return { label: shortDate(week[0]!), full: `${shortDate(week[0]!)} to ${shortDate(week.at(-1)!)}`, values: { rate: c === null ? null : Math.round(c * 100) } };
    });
  }, [diary, at, s.weekStart]);
  const daily = (values: (d: Period['days'][number]) => Record<string, number>) => p.days.map((d) => ({ label: weekdayName(d.date, 'short'), full: fullDate(d.date), values: d.date <= diary.today ? values(d) : {} }));
  const sessions = p.past.reduce((n, d) => n + d.study.filter((x) => x.actual > 0).length, 0);
  const planned = p.past.reduce((n, d) => n + d.study.length, 0);
  const none = 'Nothing recorded this week yet.';
  return (
    <>
      <Panel i={1} title={`${shortDate(days[0]!)} to ${shortDate(days.at(-1)!)}`}>
        <Facts cols="grid-cols-2 sm:grid-cols-3 lg:grid-cols-5">
          <Fact label="Completion" value={percent(completion(p))} detail={`${p.tasksDone + p.habitsDone} of ${p.tasksPlanned + p.habitsDue} tasks and habits`} />
          <Fact label="Focus" value={duration(Math.round(p.focusMinutes))} detail={`on ${plural(p.focusDays, 'day')}`} />
          <Fact label="Study sessions" value={sessions} detail={planned ? `of ${planned} planned, ${duration(p.studyMinutes)}` : 'none planned'} />
          <Fact label="Water" value={s.waterTarget ? `${p.water.met} of ${p.water.logged}` : litres(p.water.average)} detail={s.waterTarget ? 'logged days reached your target' : 'a day on average'} />
          <Fact label="Sleep" value={p.sleep.nights.length ? duration(Math.round(p.sleep.average)) : '\u2013'} detail={p.sleep.nights.length ? steadiness(p.sleep.spread) : 'No nights logged'} />
        </Facts>
      </Panel>
      <div className="mt-5 grid items-start gap-5 lg:grid-cols-2 [&>*]:min-w-0">
        <Panel i={2}>
          <BarFigure title="Tasks" explains="What was planned for each day, and how much of it was finished." stacked data={daily((d) => ({ done: d.tasksDone, open: d.tasks.length - d.tasksDone }))} series={[{ key: 'done', label: 'Finished', tint: 'sage' }, { key: 'open', label: 'Left open', tint: 'stone' }]} empty={none} />
        </Panel>
        <Panel i={3}>
          <LineFigure title="Completion, week by week" explains="Tasks and habits finished, out of all that were planned. Each point is one week." first="Week" near data={recent} series={[{ key: 'rate', label: 'Completion', tint: 'sage' }]} format={(n) => `${n}%`} domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} empty={none} />
        </Panel>
        <Panel i={4}>
          <BarFigure title="Focus" explains="Minutes of timed focus on each day." data={daily((d) => ({ focus: d.focusMinutes }))} series={[{ key: 'focus', label: 'Focus', tint: 'amber' }]} unit="minutes" format={(n) => duration(Math.round(n))} target={{ value: s.focusTarget, label: 'Daily aim' }} empty={none} />
        </Panel>
        <Panel i={5}>
          <BarFigure title="Study" explains="Time logged in the study planner for placement preparation." data={daily((d) => ({ study: d.studyMinutes }))} series={[{ key: 'study', label: 'Study', tint: 'clay' }]} unit="minutes" format={(n) => duration(Math.round(n))} target={{ value: s.studyTarget, label: 'Daily aim' }} empty={none} />
        </Panel>
        <Panel i={6}>
          <BarFigure title="Water" explains={s.waterTarget ? 'Each day against the target you set for yourself.' : 'What you drank each day. You have not set a target, and you do not need one.'} data={daily((d) => ({ water: d.water }))} series={[{ key: 'water', label: 'Water', tint: 'blue' }]} format={litres} axis={(n) => `${n / 1000} L`} target={s.waterTarget ? { value: s.waterTarget, label: 'Your target' } : null} height={250} empty={none} />
        </Panel>
        <Panel i={7}>
          <SleepWeek diary={diary} at={at} title="Sleep" />
        </Panel>
      </div>
    </>
  );
}

function Monthly({ diary, at }: { diary: Diary; at: DateKey }) {
  const s = diary.settings;
  const month = monthOf(at);
  const keys = useMemo(() => monthDays(month), [month]);
  const p = useMemo(() => summarise(diary, keys), [diary, keys]);
  const goals = useMemo(() => goalsDuring(diary, keys[0]!, keys.at(-1)!), [diary, keys]);
  const reached = goals.filter((g) => g.goal.status === 'completed' && g.goal.completedOn?.startsWith(month)).length;
  const weeks = useMemo(() => weeksOfMonth(month, s.weekStart).map((w) => ({ label: `${dayNumber(w[0]!)}\u2013${dayNumber(w.at(-1)!)}`, full: `${shortDate(w[0]!)} to ${shortDate(w.at(-1)!)}`, values: { study: w[0]! <= diary.today ? w.reduce((n, d) => n + (d <= diary.today ? diary.day(d).studyMinutes : 0), 0) : null } })), [diary, month, s.weekStart]);
  const line = (value: (d: Period['days'][number]) => number | null) => p.days.map((d) => ({ label: String(dayNumber(d.date)), full: fullDate(d.date), values: { v: d.date <= diary.today ? value(d) : null } }));
  const before = MONTHS.includes(addMonths(month, -1)) ? addMonths(month, -1) : null;
  const last = useMemo(() => (before ? summarise(diary, monthDays(before)) : null), [diary, before]);
  const compare = (a: number | null, b: number | null | undefined) => (a === null || b === null || b === undefined || !last?.activeDays ? undefined : a === b ? `the same as ${monthName(before!)}` : `${Math.abs(a - b)} ${a > b ? 'more' : 'less'} than ${monthName(before!)}`);
  const none = 'Nothing recorded this month yet.';
  return (
    <>
      <Panel i={1} title={monthName(month)}>
        <Facts cols="grid-cols-2 sm:grid-cols-3 lg:grid-cols-5">
          <Fact label="Goals reached" value={reached} detail={`${plural(goals.length, 'goal')} under way or reached`} />
          <Fact label="Study" value={hours(p.studyMinutes)} unit="hours" detail={`${plural(p.solved, 'problem')} solved`} />
          <Fact label="Average score" value={p.score ?? '\u2013'} detail={compare(p.score, last?.score) ?? `over ${plural(p.activeDays, 'active day')}`} />
          <Fact label="Habits kept" value={percent(rateOf(p))} detail={`${p.habitsDone} of ${p.habitsDue}`} />
          <Fact label="Sleep" value={p.sleep.nights.length ? duration(Math.round(p.sleep.average)) : '\u2013'} detail={p.sleep.nights.length ? 'a night on average' : 'No nights logged'} />
        </Facts>
      </Panel>
      <div className="mt-5 grid items-start gap-5 lg:grid-cols-2 [&>*]:min-w-0">
        <Panel i={2} className="lg:col-span-2">
          <LineFigure title="Productivity" explains="The activity score of each day, from 0 to 100. Days without a record leave a gap." data={line((d) => lensValue(d, 'productivity', s))} series={[{ key: 'v', label: 'Activity score', tint: 'sage' }]} domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} height={210} empty={none} />
        </Panel>
        <Panel i={3}>
          <LineFigure title="Health" explains="How close each day came to your own targets, averaged over what you logged." data={line((d) => { const v = healthValue(d, s); return v === null ? null : Math.round(v * 100); })} series={[{ key: 'v', label: 'Of your targets', tint: 'blue' }]} format={(n) => `${n}%`} domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} empty={none} />
        </Panel>
        <Panel i={4}>
          <BarFigure title="Study" explains="Time logged in the study planner, week by week." first="Week" data={weeks} series={[{ key: 'study', label: 'Study', tint: 'clay' }]} unit="minutes" format={(n) => duration(Math.round(n))} target={{ value: s.weeklyStudyTarget, label: 'Weekly aim' }} empty={none} />
        </Panel>
        <Panel i={5} title="Habit consistency" note="Days kept, out of days due in this month.">
          {p.habits.length ? <Shares label="Habit consistency" max={1} tint="sage" items={p.habits.filter((h) => h.rate !== null).map((h) => ({ id: h.habit.id, label: h.habit.name, value: h.rate!, text: `${Math.round(h.rate! * 100)}%`, detail: `${h.done} of ${h.scheduled}` }))} /> : <Empty small title="No habits this month" />}
        </Panel>
        <Panel i={6} title="Goals" note="Progress from milestones and finished tasks, as it stands today.">
          {goals.length ? <Shares label="Goal progress" max={100} tint="sage" items={goals.map(({ goal, percent: v }) => ({ id: goal.id, label: goal.title, value: goal.status === 'completed' ? 100 : v, text: goal.status === 'completed' ? 'Reached' : `${v}%` }))} /> : <Empty small title="No goals this month" action={<Link to="/goals" className="underline underline-offset-4">Set one</Link>} />}
        </Panel>
      </div>
    </>
  );
}

function Yearly({ diary }: { diary: Diary }) {
  const [lens, setLens] = useState<Lens>('productivity');
  const [measure, setMeasure] = useState<Measure>('tasks');
  const year = useMemo(() => summarise(diary, YEAR_DAYS), [diary]);
  const stats = useMemo(() => yearStats(diary), [diary]);
  const climb = useMemo(() => yearJourney(diary), [diary]);
  const months = useMemo(() => byMonth(diary), [diary]);
  const goals = useMemo(() => goalsDuring(diary, FIRST_DAY, LAST_DAY).filter((g) => g.goal.horizon === 'yearly' || g.goal.horizon === 'quarterly' || g.goal.status === 'completed'), [diary]);
  const m = MEASURES.find((x) => x.id === measure)!;
  const format = m.unit === 'minutes' ? (n: number) => duration(Math.round(n)) : m.unit === 'percent' ? (n: number) => `${n}%` : (n: number) => n.toLocaleString('en-US');
  return (
    <>
      <Panel i={1} title="Totals">
        <Facts cols="grid-cols-2 sm:grid-cols-4 xl:grid-cols-7">
          <Fact label="Tasks finished" value={year.tasksDone.toLocaleString('en-US')} detail={year.tasksPlanned ? `of ${year.tasksPlanned.toLocaleString('en-US')} planned` : undefined} />
          <Fact label="Focus" value={hours(year.focusMinutes)} unit="hours" detail={`on ${plural(year.focusDays, 'day')}`} />
          <Fact label="Placement study" value={hours(year.studyMinutes)} unit="hours" detail={`${plural(year.solved, 'problem')} solved`} />
          <Fact label="Journal" value={year.entries.length} unit={year.entries.length === 1 ? 'page' : 'pages'} detail={plural(year.words, 'word')} />
          <Fact label="Habits kept" value={percent(rateOf(year))} detail={`${year.habitsDone.toLocaleString('en-US')} of ${year.habitsDue.toLocaleString('en-US')}`} />
          <Fact label="Milestones" value={year.milestones.length} detail="reached or marked" />
          <Fact label="Active days" value={stats.active} detail={`of ${stats.elapsed} so far`} />
        </Facts>
      </Panel>
      <Panel i={2} className="mt-5" title="365 days" note={LENSES.find((l) => l.id === lens)!.explains} actions={<MoreLink to="/year">Year in Color</MoreLink>}>
        <div className="no-bar -mx-1 mb-4 max-w-full overflow-x-auto px-1">
          <Segmented size="sm" value={lens} onChange={setLens} options={LENSES} label="What the colours show" />
        </div>
        <YearDots diary={diary} lens={lens} layout="year" />
        <Legend lens={lens} levels={diary.settings.score.levels} />
      </Panel>
      <div className="mt-5 grid items-start gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] [&>*]:min-w-0">
        <Panel i={3}>
          <div className="no-bar -mx-1 mb-5 max-w-full overflow-x-auto px-1">
            <Segmented size="sm" value={measure} onChange={setMeasure} options={MEASURES} label="What to compare" />
          </div>
          <BarFigure title="Month by month" explains={m.explains} first="Month" data={months.map((x) => ({ label: monthName(x.month, 'short'), full: monthName(x.month), values: { v: x.values[measure] } }))} series={[{ key: 'v', label: m.label, tint: m.tint }]} unit={m.unit === 'minutes' ? 'minutes' : 'number'} format={format} domain={m.unit === 'percent' ? [0, 100] : undefined} ticks={m.unit === 'percent' ? [0, 25, 50, 75, 100] : undefined} height={230} empty="Nothing recorded for this yet." />
        </Panel>
        <div className="grid gap-5">
          <Panel i={4} title="Goals for the year" note={`Together they have carried the climber ${climb.percent}% of the way.`} actions={<MoreLink to="/goals">Open</MoreLink>}>
            {goals.length ? <Shares label="Goal progress" max={100} tint="sage" items={goals.map(({ goal, percent: v }) => ({ id: goal.id, label: goal.title, value: goal.status === 'completed' ? 100 : v, text: goal.status === 'completed' ? 'Reached' : `${v}%` }))} /> : <Empty small title="No yearly goals yet" />}
          </Panel>
          <Panel i={5} title="Milestones">
            {year.milestones.length ? (
              <ol className="space-y-2.5">
                {year.milestones
                  .slice(-8)
                  .reverse()
                  .map((x, i) => (
                    <li key={i} className="flex gap-3">
                      <Flag size={15} strokeWidth={1.7} className="mt-1 shrink-0" style={{ color: 'var(--milestone)' }} aria-hidden />
                      <span className="min-w-0 flex-1">{x.title}</span>
                      <span className="t-note shrink-0 pt-0.5">{shortDate(x.date)}</span>
                    </li>
                  ))}
              </ol>
            ) : (
              <Empty small icon={Flag} title="None yet">
                Finish a goal milestone, or mark a day in Year in Color.
              </Empty>
            )}
            {year.milestones.length > 8 && (
              <Link to="/journal/vault" className="mt-4 inline-flex items-center gap-1.5 rounded-md text-[0.88rem] text-ink-2 underline decoration-line underline-offset-4 hover:text-ink">
                See them all in the vault <ArrowRight size={13} aria-hidden />
              </Link>
            )}
          </Panel>
        </div>
      </div>
    </>
  );
}

const WORDS: [string, string][] = [
  ['Activity score', 'From 0 to 100. Tasks, habits, focus, health, placement and journal each count as much as the weight you gave them on the Year in Color page.'],
  ['Completion', 'Tasks finished and habits kept, out of everything that was planned. Today\u2019s open tasks count from tomorrow.'],
  ['Consistency', 'How often a habit was kept on the days it was due. Pauses are left out.'],
  ['Active day', 'A day with at least one thing recorded, however small.'],
  ['Steady sleep', 'How far the middle of your nights moves from one to the next. It says nothing about sleep quality, and nothing here measures that.'],
  ['Focus', 'Finished sessions, early endings you chose to keep, and stopwatch time you marked as focus.'],
];
function Meanings() {
  return (
    <div className="glass rise mt-5 px-6 py-4">
      <Fold summary="What these numbers mean">
        <dl className="grid gap-x-10 gap-y-4 pt-3 pb-2 md:grid-cols-2">
          {WORDS.map(([k, v]) => (
            <div key={k}>
              <dt className="font-medium">{k}</dt>
              <dd className="t-label mt-0.5 leading-relaxed">{v}</dd>
            </div>
          ))}
        </dl>
      </Fold>
    </div>
  );
}
