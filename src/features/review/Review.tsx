import { ArrowRight, Check, Flag, Minus } from 'lucide-react';
import { useEffect, useMemo } from 'react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router';
import { Ledger, statement } from './Ledger';
import { Reflection } from './Reflection';
import { Retrospective } from './Retrospective';
import { TaskRow } from '../today/TaskRow';
import { useCovered } from '../journal/lock';
import { moveTask } from '../../logic/actions';
import { useDiary, type Diary } from '../../logic/diary';
import { draftDaily, draftMonthly, draftWeekly, summarise, type Period } from '../../logic/insights';
import { dayOfKey, isBegun, MOOD_OF, periodKey, QUESTIONS, type Span } from '../../logic/review';
import { AREAS, scoreDay } from '../../logic/score';
import { goalsDuring } from '../../logic/tracking';
import { rows, useSettings } from '../../data/store';
import { ENTRY_TYPE, MOOD } from '../../data/constants';
import { addDays, addMonths, clampToYear, fullDate, inWords, inYear, isDateKey, longDate, mediumDate, monthDays, monthName, monthOf, MONTHS, shortDate, weekdayName, weekOf, type DateKey } from '../../lib/dates';
import { Button } from '../../ui/button';
import { Shares } from '../../ui/charts';
import { cn, step, tintVar } from '../../ui/cn';
import { PeriodNav } from '../../ui/dates';
import { Bar, Empty, Fold, PageHeader, Panel, Ring, TabLinks } from '../../ui/display';
import { toastUndo } from '../../ui/toast';

const TABS = [
  { to: '/review/daily', label: 'Day' },
  { to: '/review/weekly', label: 'Week' },
  { to: '/review/monthly', label: 'Month' },
  { to: '/review/yearly', label: 'Year' },
];
const LEAD: Record<Span, string> = {
  daily: 'A few honest lines before the day closes.',
  weekly: 'Step back far enough to see the pattern.',
  monthly: 'What the days added up to.',
  yearly: 'Everything 2027 gave you, in your own words.',
};

export default function Review() {
  const { period } = useParams();
  const [params, setParams] = useSearchParams();
  const diary = useDiary();
  const span = (['daily', 'weekly', 'monthly', 'yearly'] as const).find((s) => s === period);
  const asked = params.get('date');
  const at = isDateKey(asked) && inYear(asked) && asked <= diary.today ? asked : diary.today;
  useEffect(() => {
    document.title = 'Review \u00b7 DAYBOOK 2027';
  }, []);
  if (!span) return <Navigate to="/review/daily" replace />;
  const go = (d: DateKey) => setParams(d === diary.today ? {} : { date: d }, { replace: true, state: { stay: true } });
  return (
    <>
      <PageHeader title={span === 'yearly' ? 'The year, looking back' : 'Review'} lead={LEAD[span]}>
        {span !== 'yearly' && (
          <div className="glass rounded-[14px] p-0.5">
            <PeriodNav span={span === 'daily' ? 'day' : span === 'weekly' ? 'week' : 'month'} at={at} onGo={go} />
          </div>
        )}
        <TabLinks items={TABS} label="Kind of review" />
      </PageHeader>
      {span === 'daily' && <Daily key={at} diary={diary} at={at} />}
      {span === 'weekly' && <Weekly diary={diary} at={at} />}
      {span === 'monthly' && <Monthly diary={diary} at={at} />}
      {span === 'yearly' && <Retrospective diary={diary} />}
      {span !== 'yearly' && <Earlier diary={diary} span={span} at={at} />}
    </>
  );
}

const SPREAD = 'grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] [&>*]:min-w-0';

function Daily({ diary, at }: { diary: Diary; at: DateKey }) {
  const go = useNavigate();
  const s = useSettings();
  const day = diary.day(at);
  const score = scoreDay(day, s);
  const open = day.tasks.filter((t) => !t.done);
  const next = addDays(at, 1);
  const parts = score.parts.filter((p) => p.inPlay);
  const kept = day.habits.filter((h) => h.status === 'done');
  const missed = day.habits.filter((h) => h.status === 'open');
  const push = () => {
    const undo = open.map((t) => moveTask(t, next));
    toastUndo(`${open.length} ${open.length === 1 ? 'task' : 'tasks'} moved to ${inWords(next, diary.today)}`, () => undo.forEach((u) => u()));
  };
  return (
    <div className={SPREAD}>
      <div className="grid gap-5">
        <Panel i={1} title="How it went" note={longDate(at)}>
          {day.scored ? (
            <div className="flex flex-wrap items-center gap-x-7 gap-y-5">
              <Ring value={score.value / 100} size={104} width={6} label="Activity score">
                <span className="t-figure text-[1.9rem]">{score.value}</span>
              </Ring>
              <dl className="min-w-48 flex-1 space-y-2.5">
                {parts.map((p) => (
                  <div key={p.area} title={AREAS.find((a) => a.id === p.area)!.how}>
                    <div className="flex justify-between text-[0.88rem]">
                      <dt className="text-ink-2">{p.label}</dt>
                      <dd className="font-mono text-[0.82rem]">{Math.round(p.value * 100)}%</dd>
                    </div>
                    <Bar value={p.value} label={p.label} className="mt-1" />
                  </div>
                ))}
              </dl>
            </div>
          ) : (
            <Empty small title={day.logged ? 'Nothing to score' : 'Nothing recorded'}>
              {day.logged ? 'What you noted is kept as it is, without a number.' : 'That is allowed. You can still write a line about it.'}
            </Empty>
          )}
        </Panel>
        {day.tasks.length > 0 && (
          <Panel
            i={3}
            title={`${day.tasksDone} of ${day.tasks.length} tasks done`}
            actions={
              open.length > 0 &&
              inYear(next) &&
              next >= diary.today && (
                <Button size="sm" icon={ArrowRight} onClick={push}>
                  Move the rest to {next === addDays(diary.today, 1) ? 'tomorrow' : 'today'}
                </Button>
              )
            }
          >
            <ul className="-mx-2">
              {[...day.tasks].sort((a, b) => +a.done - +b.done).map((t) => (
                <TaskRow key={t.key} item={t} compact />
              ))}
            </ul>
          </Panel>
        )}
        {kept.length + missed.length > 0 && (
          <Panel i={4} title="Habits">
            <ul className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
              {[...kept, ...missed].map((h) => (
                <li key={h.habit.id} className={cn('flex items-center gap-2.5', h.status !== 'done' && 'text-ink-3')}>
                  {h.status === 'done' ? <Check size={15} strokeWidth={2.2} style={{ color: tintVar('sage') }} aria-label="Kept" /> : <Minus size={15} aria-label="Not yet" />}
                  <span className="truncate">{h.habit.name}</span>
                </li>
              ))}
            </ul>
          </Panel>
        )}
      </div>
      <div>
        <Reflection span="daily" at={at} title={at === diary.today ? 'Today, in my words' : 'That day, in my words'} date={at} drafts={() => draftDaily(diary, at)} />
        <div className="rise mt-4 flex flex-wrap justify-end gap-2" style={step(4)}>
          <Button className="glass" onClick={() => go(day.entries.length ? `/journal/${day.entries.at(-1)!.id}` : `/journal/new?date=${at}`)}>
            {day.entries.length ? 'Open the journal page' : 'Write a full page instead'}
          </Button>
          {at === diary.today && (
            <Button variant="primary" onClick={() => (go('/today'), void 0)}>
              Close the day
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

function Weekly({ diary, at }: { diary: Diary; at: DateKey }) {
  const { weekStart } = diary.settings;
  const days = useMemo(() => weekOf(at, weekStart).filter(inYear), [at, weekStart]);
  const p = useMemo(() => summarise(diary, days), [diary, days]);
  const before = useMemo(() => {
    const d = weekOf(addDays(days[0]!, -1), weekStart).filter(inYear);
    return inYear(addDays(days[0]!, -1)) ? summarise(diary, d) : null;
  }, [diary, days, weekStart]);
  const title = `${shortDate(days[0]!)} to ${shortDate(days.at(-1)!)}`;
  return (
    <div className={SPREAD}>
      <div className="grid gap-5">
        <Facts diary={diary} p={p} before={before} last="the week before" />
        {p.habits.length > 0 && (
          <Panel i={3} title="Habits, day by day">
            <table className="w-full text-[0.92rem]">
              <thead>
                <tr className="t-note">
                  <th className="sr-only">Habit</th>
                  {days.map((d) => (
                    <th key={d} className="w-6 pb-2 text-center font-normal sm:w-7" abbr={weekdayName(d)}>
                      {weekdayName(d, 'narrow')}
                    </th>
                  ))}
                  <th className="w-12 pb-2 text-right font-normal">Kept</th>
                </tr>
              </thead>
              <tbody>
                {p.habits.map(({ habit, rate }) => {
                  const log = diary.habitDays(habit.id);
                  return (
                    <tr key={habit.id}>
                      <th scope="row" className="py-1.5 pr-3 text-left leading-snug font-normal">
                        {habit.name}
                      </th>
                      {days.map((d) => {
                        const status = log?.get(d)?.status;
                        return (
                          <td key={d} className="text-center">
                            <span className={cn('inline-block size-3 rounded-full', status !== 'done' && (status === 'skipped' ? 'ring-1 ring-ink-3/60 ring-inset' : 'bg-[var(--level-0)]'), d > diary.today && 'opacity-40')} style={status === 'done' ? { background: tintVar(habit.color) } : undefined} />
                            <span className="sr-only">{status === 'done' ? 'kept' : status === 'skipped' ? 'skipped' : d > diary.today ? 'ahead' : 'not kept'}</span>
                          </td>
                        );
                      })}
                      <td className="text-right font-mono text-[0.84rem]">{rate === null ? '' : `${Math.round(rate * 100)}%`}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Panel>
        )}
        <Work p={p} />
        <Pages p={p} i={5} />
      </div>
      <Reflection span="weekly" at={periodKey('weekly', at, weekStart)} title={title} date={days.filter((d) => d <= diary.today).at(-1) ?? days[0]!} drafts={() => draftWeekly(p)} className="lg:sticky lg:top-16" />
    </div>
  );
}

function Monthly({ diary, at }: { diary: Diary; at: DateKey }) {
  const month = monthOf(at);
  const p = useMemo(() => summarise(diary, monthDays(month)), [diary, month]);
  const last = addMonths(month, -1);
  const before = useMemo(() => (MONTHS.includes(last) ? summarise(diary, monthDays(last)) : null), [diary, last]);
  const goals = useMemo(() => goalsDuring(diary, `${month}-01`, monthDays(month).at(-1)!), [diary, month]);
  return (
    <div className={SPREAD}>
      <div className="grid gap-5">
        <Facts diary={diary} p={p} before={before} last={monthName(MONTHS.includes(last) ? last : month)} />
        {goals.length > 0 && (
          <Panel i={3} title="Goals" note={month === monthOf(diary.today) ? 'Where each one stands now' : 'Where each one stands today'}>
            <Shares label="Goal progress" max={100} tint="sage" items={goals.map(({ goal, percent }) => ({ id: goal.id, label: goal.title, value: goal.status === 'completed' ? 100 : percent, text: goal.status === 'completed' ? 'Reached' : `${percent}%` }))} />
          </Panel>
        )}
        {p.milestones.length > 0 && (
          <Panel i={4} title="Reached this month">
            <ul className="space-y-2.5">
              {p.milestones.map((m, i) => (
                <li key={i} className="flex gap-3">
                  <Flag size={15} strokeWidth={1.7} className="mt-1 shrink-0" style={{ color: 'var(--milestone)' }} aria-hidden />
                  <span className="min-w-0 flex-1">{m.title}</span>
                  <span className="t-note shrink-0 pt-0.5">{shortDate(m.date)}</span>
                </li>
              ))}
            </ul>
          </Panel>
        )}
        {p.moods.length > 1 && (
          <Panel i={5} title="Moods">
            <Shares label="Days with each mood" items={p.moods.slice().sort((a, b) => b.days - a.days).map((m) => ({ id: m.mood, label: MOOD[m.mood].label, value: m.days, text: `${m.days} ${m.days === 1 ? 'day' : 'days'}`, tint: MOOD[m.mood].tint }))} />
          </Panel>
        )}
        {p.habits.length > 0 && (
          <Panel i={6} title="Habits">
            <Shares label="Habit consistency" max={1} tint="sage" items={p.habits.filter((h) => h.rate !== null).map((h) => ({ id: h.habit.id, label: h.habit.name, value: h.rate!, text: `${Math.round(h.rate! * 100)}%` }))} />
          </Panel>
        )}
        <Work p={p} />
        <Pages p={p} i={8} />
      </div>
      <Reflection span="monthly" at={month} title={monthName(month)} date={p.past.at(-1)?.date ?? `${month}-01`} drafts={() => draftMonthly(diary, p)} className="lg:sticky lg:top-16" />
    </div>
  );
}

function Facts({ diary, p, before, last }: { diary: Diary; p: Period; before: Period | null; last: string }) {
  const lines = statement(diary, p, before, last);
  return (
    <Panel i={1} title="In numbers" note={p.activeDays ? `From ${p.activeDays} ${p.activeDays === 1 ? 'day' : 'days'} with something recorded` : undefined}>
      {lines.length ? (
        <Ledger rows={lines} />
      ) : (
        <Empty small title="Nothing recorded yet">
          The numbers appear as you use the other pages.
        </Empty>
      )}
    </Panel>
  );
}

/** What was finished and what was not, by name. */
function Work({ p }: { p: Period }) {
  if (!p.tasksPlanned) return null;
  const names = (list: Period['finished']) => (
    <ul className="space-y-1.5 pt-1 pb-3 pl-6 text-[0.94rem]">
      {list.map((t) => (
        <li key={t.key} className="flex justify-between gap-4">
          <span className="min-w-0">{t.task.title}</span>
          <span className="t-note shrink-0 pt-0.5">{shortDate(t.date)}</span>
        </li>
      ))}
    </ul>
  );
  return (
    <Panel i={7} title="Tasks by name">
      {p.finished.length > 0 && <Fold summary={`${p.finished.length} finished`}>{names(p.finished)}</Fold>}
      {p.open.length > 0 && <Fold summary={`${p.open.length} left open`}>{names(p.open)}</Fold>}
    </Panel>
  );
}

function Pages({ p, i }: { p: Period; i: number }) {
  const covered = useCovered();
  if (!p.entries.length) return null;
  return (
    <Panel i={i} title="From the journal">
      <ul className="divide-y">
        {p.entries.slice(-8).map((e) => (
          <li key={e.id}>
            <Link to={`/journal/${e.id}`} className="flex items-baseline justify-between gap-4 rounded-md py-2 hover:text-accent">
              <span className="min-w-0 truncate font-serif">{covered ? ENTRY_TYPE[e.type].label : e.title || fullDate(e.date)}</span>
              <span className="t-note shrink-0">{mediumDate(e.date)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

/** Reviews already written, to read again. */
function Earlier({ diary, span, at }: { diary: Diary; span: Exclude<Span, 'yearly'>; at: DateKey }) {
  const { weekStart } = diary.settings;
  const here = periodKey(span, at, weekStart);
  const list = rows<'review_entries'>(diary.t.review_entries).filter((r) => r.period === span && r.key !== here && isBegun(r)).sort((a, b) => (a.key < b.key ? 1 : -1)).slice(0, 6);
  if (!list.length) return null;
  const name = (key: string) => {
    const d = dayOfKey(span, key);
    if (span === 'daily') return fullDate(d);
    if (span === 'monthly') return monthName(key);
    const week = weekOf(d, weekStart).filter(inYear);
    return `${shortDate(week[0]!)} to ${shortDate(week.at(-1)!)}`;
  };
  return (
    <section className="mt-9">
      <h2 className="rise mb-3 font-serif text-[1.25rem] font-medium text-sky-ink">Earlier reviews</h2>
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {list.map((r, i) => {
          const first = QUESTIONS[span].map((q) => r.answers[q.id]).find(Boolean);
          return (
            <li key={r.id} className="rise" style={step(i)}>
              <Link to={`/review/${span}?date=${clampToYear(dayOfKey(span, r.key))}`} className="glass block h-full px-5 py-4 transition hover:brightness-[1.03]">
                <span className="block font-serif text-[1.05rem]">{name(r.key)}</span>
                {r.rating > 0 && <span className="t-note block">{MOOD_OF[span][r.rating]}</span>}
                {first && <span className="mt-2 line-clamp-3 block font-serif text-[0.95rem] leading-relaxed text-ink-2 italic">{first}</span>}
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
