import { ArrowRight, CalendarPlus, Check, PencilLine, Sunrise, Target, X } from 'lucide-react';
import { AnimatePresence } from 'motion/react';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router';
import { MonthTurn, readyToTurn } from './MonthTurn';
import { createNew } from '../capture/capture';
import { sinceBackup } from '../settings/since';
import { setGoalStatus } from '../../logic/actions';
import { useDiary, type Diary } from '../../logic/diary';
import { goalProgress } from '../../logic/goals';
import { isArchived } from '../../logic/habits';
import { summarise } from '../../logic/insights';
import { addMonthlyGoal, blankPlan, carryGoal, draftReset, goalsOfMonth, letGo, monthToPlan, plan, planId } from '../../logic/reset';
import { data, put, rows, useRow } from '../../data/store';
import { EVENT_KIND } from '../../data/constants';
import type { Goal, MonthlyPlan } from '../../data/types';
import { addMonths, duration, inYear, monthDays, monthName, monthOf, MONTHS, monthStart, shortDate, type MonthKey } from '../../lib/dates';
import { Button } from '../../ui/button';
import { cn, step } from '../../ui/cn';
import { PeriodNav } from '../../ui/dates';
import { PageHeader } from '../../ui/display';
import { AddLine, DraftText, useDraft } from '../../ui/forms';
import { toast, toastUndo } from '../../ui/toast';

/** A month closing on the left, a month opening on the right. */
export default function MonthlyReset() {
  const { month: asked } = useParams();
  const go = useNavigate();
  const diary = useDiary();
  const [turning, setTurning] = useState(false);
  useEffect(() => {
    document.title = 'Monthly Reset \u00b7 DAYBOOK 2027';
  }, []);
  const month = asked && MONTHS.includes(asked) ? asked : null;
  const saved = useRow('monthly_plans', planId(month ?? monthToPlan(diary.today)));
  const done = useCallback(() => {
    setTurning(false);
    void go('/today');
  }, [go]);
  if (asked && !month) return <Navigate to="/reset" replace />;
  const m = month ?? monthToPlan(diary.today);
  const before = addMonths(m, -1);
  const last = MONTHS.includes(before) ? before : null;
  const p: MonthlyPlan = saved ?? ({ ...blankPlan(m), createdAt: '', updatedAt: '' } as MonthlyPlan);
  const now = m === monthOf(diary.today);
  const { lastBackup } = diary.settings;
  const stale = !lastBackup || Date.now() - Date.parse(lastBackup) > 20 * 86_400_000;
  const begin = async () => {
    plan(m, { opened: true });
    await readyToTurn();
    setTurning(true);
  };
  return (
    <>
      <PageHeader title="Monthly Reset" lead={last ? `Put ${monthName(last)} down gently. Pick up only what belongs in ${monthName(m)}.` : 'Put 2026 down gently. Pick up only what belongs in January.'}>
        <div className="glass rounded-[14px] p-0.5">
          <PeriodNav span="month" at={`${m}-01`} ahead onGo={(d) => void go(`/reset/${monthOf(d)}`, { replace: true, state: { stay: true } })} />
        </div>
      </PageHeader>
      <div className="grid gap-4 lg:grid-cols-2 lg:gap-0">
        <Closing key={`c${m}`} diary={diary} month={m} last={last} p={p} />
        <Opening key={`o${m}`} diary={diary} month={m} p={p} />
      </div>
      <div className="rise mt-6 flex flex-wrap items-center justify-center gap-4" style={step(5)}>
        <Button variant="primary" size="lg" icon={Sunrise} onClick={() => void begin()}>
          {p.opened ? `See ${monthName(m)} rise again` : now ? `Begin ${monthName(m)}` : `${monthName(m)} is ready`}
        </Button>
      </div>
      <p className="rise mt-3 text-center text-[0.86rem] text-sky-ink-2" style={step(6)}>
        Everything saves as you write. Nothing from {last ? monthName(last) : 'before'} is deleted.{' '}
        {last && stale && (
          <>
            {sinceBackup(lastBackup)}{' '}
            <Link to="/settings#diary" className="rounded-sm underline decoration-current/50 underline-offset-4 hover:decoration-current">
              Save one now
            </Link>
          </>
        )}
      </p>
      <AnimatePresence>{turning && <MonthTurn from={last ? monthName(last) : '2026'} to={monthName(m)} theme={p.theme} priorities={p.priorities.filter(Boolean)} onDone={done} />}</AnimatePresence>
    </>
  );
}

const Part = ({ title, note, children, action }: { title: string; note?: ReactNode; children: ReactNode; action?: ReactNode }) => (
  <section className="pt-7">
    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2">
      <h3 className="font-serif text-[1.1rem] font-semibold italic">{title}</h3>
      {action}
    </div>
    {note && <p className="mt-0.5 text-[0.84rem] opacity-70">{note}</p>}
    <div className="mt-2">{children}</div>
  </section>
);
const Written = ({ month, field, saved, hint, label, lines = 2 }: { month: MonthKey; field: keyof MonthlyPlan; saved: string; hint: string; label: string; lines?: number }) => (
  <DraftText bare minRows={lines} maxLength={8000} saved={saved} onSave={(text) => plan(month, { [field]: text })} aria-label={label} placeholder={hint} className="font-serif text-[1.06rem] !leading-[1.75] text-paper-ink placeholder:text-paper-ink/65" />
);
const smallButton = 'inline-flex h-8 shrink-0 items-center whitespace-nowrap gap-1.5 rounded-full border px-3 text-[0.82rem] transition';

function Closing({ diary, month, last, p }: { diary: Diary; month: MonthKey; last: MonthKey | null; p: MonthlyPlan }) {
  const facts = useMemo(() => (last ? summarise(diary, monthDays(last)) : null), [diary, last]);
  const habits = rows<'habits'>(diary.t.habits).filter((h) => !isArchived(h, diary.today) && h.startDate < monthStart(month));
  const rate = new Map(facts?.habits.map((h) => [h.habit.id, h.rate]) ?? []);
  const open = last ? goalsOfMonth(diary, last).filter((g) => g.status === 'active' || g.status === 'paused') : [];
  const leaving = habits.filter((h) => p.dropHabits.includes(h.id) && !h.archivedOn);
  const name = last ? monthName(last) : '2026';
  const choose = (id: string, to: 'keep' | 'drop') => {
    const now = data().monthly_plans[planId(month)] ?? p;
    const field = to === 'keep' ? 'keepHabits' : 'dropHabits';
    const other = to === 'keep' ? 'dropHabits' : 'keepHabits';
    const on = now[field].includes(id);
    plan(month, { [field]: on ? now[field].filter((x) => x !== id) : [...now[field], id], [other]: now[other].filter((x) => x !== id) });
  };
  const fill = () => {
    if (!facts || !last) return;
    const now = data().monthly_plans[planId(month)] ?? p;
    const draft = draftReset(facts, last);
    const change = { ...(now.achievements.trim() || !draft.achievements ? {} : { achievements: draft.achievements }), ...(now.challenges.trim() || !draft.challenges ? {} : { challenges: draft.challenges }) };
    if (!Object.keys(change).length) return toast('Nothing to add', { detail: facts.activeDays ? 'Your own words are already there.' : `Nothing was recorded in ${name}.` });
    plan(month, change);
    toast('Started from your records', { kind: 'done', detail: 'Change it until it sounds like you.', action: { label: 'Undo', run: () => plan(month, { achievements: now.achievements, challenges: now.challenges }) } });
  };
  const strip = facts?.activeDays
    ? [
        [facts.tasksDone.toLocaleString('en-US'), 'tasks'],
        [duration(Math.round(facts.focusMinutes)), 'focus'],
        [facts.habitsDue ? `${Math.round((facts.habitsDone / facts.habitsDue) * 100)}%` : '\u2013', 'habits kept'],
        [facts.score === null ? '\u2013' : String(facts.score), 'average score'],
      ]
    : null;
  return (
    <section aria-label={`Looking back at ${name}`} className="paper paper-left rise px-6 pt-8 pb-10 sm:px-10" style={step(1)}>
      <p className="text-[0.9rem] opacity-70">Closing</p>
      <h2 className="mt-1 font-serif text-[clamp(2rem,1.6rem+1.6vw,2.9rem)] leading-none font-medium opacity-80">{name}</h2>
      {strip && (
        <dl className="mt-6 grid grid-cols-2 gap-4 border-y py-4 sm:grid-cols-4" style={{ borderColor: 'var(--paper-line)' }}>
          {strip.map(([value, label]) => (
            <div key={label}>
              <dd className="t-figure text-[1.25rem]">{value}</dd>
              <dt className="text-[0.8rem] opacity-70">{label}</dt>
            </div>
          ))}
        </dl>
      )}
      <Part
        title="What did I achieve?"
        action={
          facts &&
          facts.activeDays > 0 && (
            <button type="button" onClick={fill} className={cn(smallButton, 'border-current/20 hover:border-current/50')}>
              <PencilLine size={13} strokeWidth={1.8} aria-hidden /> Start from my records
            </button>
          )
        }
      >
        <Written month={month} field="achievements" saved={p.achievements} label="Achievements" hint={last ? 'The finished things, and the brave ones' : 'What 2026 gave you'} />
      </Part>
      <Part title="What was hard?">
        <Written month={month} field="challenges" saved={p.challenges} label="Challenges" hint="Name it. That is most of putting it down." />
      </Part>
      <Part title="What did it teach me?">
        <Written month={month} field="lessons" saved={p.lessons} label="Lessons" hint="One line you would tell yourself a month ago" />
      </Part>
      <Part title="Habits, to keep or let go" note={habits.length ? undefined : 'Habits you track will be listed here at the end of a month.'}>
        <ul className="divide-y" style={{ borderColor: 'var(--paper-line)' }}>
          {habits.map((h) => {
            const r = rate.get(h.id);
            const keep = p.keepHabits.includes(h.id);
            const drop = p.dropHabits.includes(h.id);
            return (
              <li key={h.id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 py-2">
                <span className={cn('min-w-0 flex-1', drop && 'line-through opacity-60')}>
                  {h.name}
                  {r !== null && r !== undefined && <span className="ml-2 font-mono text-[0.8rem] opacity-70">{Math.round(r * 100)}%</span>}
                </span>
                {h.archivedOn ? (
                  <span className="text-[0.82rem] opacity-70">Ends {shortDate(h.archivedOn)}</span>
                ) : (
                  <span role="group" aria-label={h.name} className="flex gap-1.5">
                    <button type="button" aria-pressed={keep} onClick={() => choose(h.id, 'keep')} className={cn(smallButton, keep ? 'border-transparent bg-accent text-on-accent' : 'border-current/20 hover:border-current/50')}>
                      <Check size={13} strokeWidth={2} aria-hidden /> Keep
                    </button>
                    <button type="button" aria-pressed={drop} onClick={() => choose(h.id, 'drop')} className={cn(smallButton, drop ? 'border-current bg-paper-ink text-paper' : 'border-current/20 hover:border-current/50')}>
                      <X size={13} strokeWidth={2} aria-hidden /> Let go
                    </button>
                  </span>
                )}
              </li>
            );
          })}
        </ul>
        {leaving.length > 0 && (
          <button type="button" onClick={() => toastUndo(`${leaving.length === 1 ? leaving[0]!.name : `${leaving.length} habits`} will end with ${name}`, letGo(leaving, month))} className="mt-3 rounded-md text-left text-[0.9rem] underline decoration-current/40 underline-offset-4 hover:decoration-current">
            End {leaving.length === 1 ? 'it' : 'them'} on {shortDate(monthStart(month))}. The history stays.
          </button>
        )}
      </Part>
      <Part title="Goals still open" note={open.length ? undefined : last ? `No monthly goal from ${name} was left open.` : 'Unfinished monthly goals will be listed here.'}>
        <ul className="divide-y">
          {open.map((g) => (
            <li key={g.id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 py-2">
              <Link to={`/goals/${g.id}`} className="min-w-0 flex-1 rounded-md hover:text-accent">
                {g.title} <span className="ml-1 font-mono text-[0.8rem] opacity-70">{goalProgress(diary, g).percent}%</span>
              </Link>
              <button type="button" className={cn(smallButton, 'border-current/20 hover:border-current/50')} onClick={() => (carryGoal(g, month), toastUndo(`Carried into ${monthName(month)}`, () => put('goals', g)))}>
                Carry over <ArrowRight size={13} aria-hidden />
              </button>
              <button type="button" className={cn(smallButton, 'border-current/20 hover:border-current/50')} onClick={() => (setGoalStatus(g, 'archived'), toastUndo('Goal archived', () => put('goals', g)))}>
                Let go
              </button>
            </li>
          ))}
        </ul>
      </Part>
      {last && (
        <Link to={`/review/monthly?date=${monthStart(last)}`} className="mt-8 inline-flex items-center gap-1.5 rounded-md text-[0.92rem] underline decoration-current/35 underline-offset-4 hover:decoration-current">
          Read the full review of {name} <ArrowRight size={14} aria-hidden />
        </Link>
      )}
    </section>
  );
}

function Opening({ diary, month, p }: { diary: Diary; month: MonthKey; p: MonthlyPlan }) {
  const name = monthName(month);
  const goals = goalsOfMonth(diary, month);
  const days = monthDays(month).filter(inYear);
  const dates = days.flatMap((d) => diary.eventsOn(d).filter((e) => e.kind !== 'event' && (e.date === d || e.repeat)).map((e) => ({ d, e })));
  const targets = [
    { field: 'habitTarget', label: 'Habits', hint: 'Keep three habits on five days a week' },
    { field: 'learningTarget', label: 'Learning', hint: 'Finish dynamic programming' },
    { field: 'healthTarget', label: 'Health', hint: 'Asleep by eleven' },
    { field: 'placementTarget', label: 'Placement', hint: 'Forty problems, two mock interviews' },
  ] as const;
  return (
    <section aria-label={`Planning ${name}`} className="paper rise px-6 pt-8 pb-10 sm:px-10" style={step(2)}>
      <p className="text-[0.9rem] opacity-70">Opening</p>
      <h2 className="mt-1 font-serif text-[clamp(2rem,1.6rem+1.6vw,2.9rem)] leading-none font-medium text-accent">{name}</h2>
      <div className="mt-6 border-y py-4" style={{ borderColor: 'var(--paper-line)' }}>
        <DraftText bare minRows={1} maxLength={160} saved={p.theme} onSave={(t) => plan(month, { theme: t.replace(/\n/g, ' ').trim() })} aria-label="Theme of the month" placeholder="A theme, in a few words" className="font-serif text-[1.45rem] !leading-snug font-medium text-paper-ink placeholder:font-normal placeholder:text-paper-ink/60" />
        <DraftText bare minRows={1} maxLength={2000} saved={p.intention} onSave={(intention) => plan(month, { intention })} aria-label="Intention for the month" placeholder="The intention behind it" className="mt-1 font-serif text-[1.02rem] !leading-relaxed text-paper-ink italic placeholder:text-paper-ink/65" />
      </div>
      <Part title="Three priorities" note="If only these three moved, it would still be a good month.">
        <ol>
          {[0, 1, 2].map((i) => (
            <Priority key={i} n={i} month={month} saved={p.priorities[i] ?? ''} />
          ))}
        </ol>
      </Part>
      <Part title={`Goals for ${name}`}>
        <ul>
          {goals.map((g) => (
            <GoalLine key={g.id} g={g} percent={goalProgress(diary, g).percent} />
          ))}
        </ul>
        <AddLine placeholder="A goal you can finish this month" label={`Add a goal for ${name}`} onAdd={(title) => addMonthlyGoal(month, title)} className="text-paper-ink [&_input]:placeholder:text-paper-ink/65" />
      </Part>
      <Part
        title="Important dates"
        action={
          <button type="button" onClick={() => createNew('event', { date: monthOf(diary.today) === month ? diary.today : monthStart(month), kind: 'important' })} className={cn(smallButton, 'border-current/20 hover:border-current/50')}>
            <CalendarPlus size={13} strokeWidth={1.8} aria-hidden /> Add a date
          </button>
        }
      >
        {dates.length > 0 && (
          <ul className="mb-2">
            {dates.slice(0, 10).map(({ d, e }) => (
              <li key={e.id + d} className="flex items-baseline gap-4 py-1">
                <span className="w-14 shrink-0 font-mono text-[0.82rem] opacity-75">{shortDate(d)}</span>
                <span className="min-w-0 flex-1">{e.title}</span>
                <span className="text-[0.8rem] opacity-70">{EVENT_KIND[e.kind].label}</span>
              </li>
            ))}
          </ul>
        )}
        <Written month={month} field="dates" saved={p.dates} label="Notes about dates" hint={dates.length ? 'Anything else to keep in mind' : 'Exams, birthdays, a day to keep free'} lines={1} />
      </Part>
      <Part title="Targets">
        <dl className="space-y-1">
          {targets.map((t) => (
            <div key={t.field} className="grid grid-cols-[5.4rem_minmax(0,1fr)] items-baseline gap-3">
              <dt className="text-[0.88rem] opacity-75">{t.label}</dt>
              <dd>
                <DraftText bare minRows={1} maxLength={390} saved={p[t.field]} onSave={(v) => plan(month, { [t.field]: v.replace(/\n/g, ' ').trim() })} aria-label={`${t.label} target`} placeholder={t.hint} className="font-serif text-[1.04rem] !leading-relaxed text-paper-ink placeholder:text-paper-ink/60" />
              </dd>
            </div>
          ))}
        </dl>
      </Part>
      <Part title="For myself and the people I love">
        <Written month={month} field="personal" saved={p.personal} label="Personal priorities" hint="A call to make, a book to read, an evening to keep" />
      </Part>
    </section>
  );
}

function Priority({ n, month, saved }: { n: number; month: MonthKey; saved: string }) {
  const [text, setText, flush] = useDraft(saved, (v) => {
    const now = data().monthly_plans[planId(month)]?.priorities ?? ['', '', ''];
    plan(month, { priorities: [0, 1, 2].map((i) => (i === n ? v.trim() : (now[i] ?? ''))) });
  });
  return (
    <li className="flex items-baseline gap-4 border-b py-1.5" style={{ borderColor: 'var(--paper-line)' }}>
      <span className="w-5 font-serif text-[1.3rem] text-accent" aria-hidden>
        {n + 1}
      </span>
      <input value={text} maxLength={390} aria-label={`Priority ${n + 1}`} onChange={(e) => setText(e.target.value)} onBlur={flush} placeholder={['The one that matters most', 'The one you keep avoiding', 'The one for yourself'][n]} className="min-w-0 flex-1 bg-transparent font-serif text-[1.08rem] placeholder:text-paper-ink/60 focus:outline-none" />
    </li>
  );
}

function GoalLine({ g, percent }: { g: Goal; percent: number }) {
  const done = g.status === 'completed';
  return (
    <li>
      <Link to={`/goals/${g.id}`} className="flex items-center gap-3 rounded-md py-1.5 hover:text-accent">
        <Target size={15} strokeWidth={1.7} className="shrink-0 opacity-70" aria-hidden />
        <span className={cn('min-w-0 flex-1', done && 'line-through opacity-65')}>{g.title}</span>
        <span className="font-mono text-[0.82rem] opacity-75">{done ? 'reached' : `${percent}%`}</span>
      </Link>
    </li>
  );
}
