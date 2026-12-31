import { Cake, CalendarClock, Check, Flag, GraduationCap, Leaf, MapPin, Moon, Mountain, PenLine, Plus, Repeat, SkipForward, Target, type LucideIcon } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { createNew, openCapture } from '../capture/capture';
import { MoodPicker, WaterAdd } from '../health/forms';
import { useCovered } from '../journal/lock';
import { WaterGlass } from '../health/WaterGlass';
import { EditWaterTarget } from '../health/WaterTarget';
import { saveDay, setHabit } from '../../logic/actions';
import { streakOf } from '../../logic/habits';
import { excerpt } from '../../logic/entries';
import { useDiary, type Day, type Diary, type HabitOn } from '../../logic/diary';
import { monthWaiting, planId } from '../../logic/reset';
import { rows, saveSettings, useRow, useSettings } from '../../data/store';
import { local, useClock } from '../../lib/clock';
import { addDays, clockTime, daysAway, inYear, LAST_DAY, monthName, monthOf, range, relativeDay, type DateKey } from '../../lib/dates';
import type { DayNote } from '../../data/types';
import { cn, step, tinted } from '../../ui/cn';
import { Button } from '../../ui/button';
import { Empty, MoreLink, Panel } from '../../ui/display';
import { DraftText, Tick } from '../../ui/forms';
import { HabitIcon } from '../../ui/habitIcons';
import { Tip } from '../../ui/overlay';

/** Four lines at the top of the page, written by hand. */
export function Highlight({ day }: { day: Day }) {
  const LINES: { key: keyof Pick<DayNote, 'important' | 'mainGoal' | 'improve' | 'lookForward'>; label: string; hint: string }[] = [
    { key: 'important', label: 'Most important', hint: 'If only one thing gets done' },
    { key: 'mainGoal', label: 'Main goal', hint: 'What today is for' },
    { key: 'improve', label: 'One thing to improve', hint: 'Something small' },
    { key: 'lookForward', label: 'Looking forward to', hint: 'There is always something' },
  ];
  const month = monthOf(day.date);
  const theme = useRow('monthly_plans', planId(month))?.theme;
  return (
    <section className="paper rise px-6 pt-5 pb-6 sm:px-7" style={step(4)} aria-label="Daily highlight">
      <h2 className="font-serif text-[1.2rem] font-semibold">Daily highlight</h2>
      {theme && (
        <p className="mt-0.5 text-[0.86rem]">
          <Link to={`/reset/${month}`} className="rounded-sm text-paper-ink/75 hover:text-accent">
            {monthName(month)}: <span className="font-serif italic">{theme}</span>
          </Link>
        </p>
      )}
      <dl className="mt-3">
        {LINES.map((l) => (
          <div key={l.key} className="border-b py-2.5 last:border-b-0 last:pb-0" style={{ borderColor: 'var(--paper-line)' }}>
            <dt>
              <label htmlFor={`hl-${l.key}`} className="text-[0.8rem] opacity-70">
                {l.label}
              </label>
            </dt>
            <dd>
              <DraftText
                key={day.date}
                id={`hl-${l.key}`}
                bare
                minRows={1}
                maxLength={390}
                saved={day.note?.[l.key] ?? ''}
                onSave={(text) => saveDay(day.date, { [l.key]: text })}
                placeholder={l.hint}
                className="font-serif text-[1.1rem] leading-[1.6] placeholder:text-paper-ink/70 placeholder:italic"
              />
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function HabitsToday({ day }: { day: Day }) {
  const diary = useDiary();
  const future = day.date > diary.today;
  return (
    <Panel i={4} title="Habits" actions={<MoreLink to="/habits">All habits</MoreLink>}>
      {day.habits.length ? (
        <ul className="-my-1">
          {day.habits.map((h) => (
            <HabitLine key={h.habit.id} on={h} date={day.date} diary={diary} disabled={future} />
          ))}
        </ul>
      ) : (
        <Empty small title="No habits yet" action={<Button size="sm" icon={Plus} onClick={() => createNew('habit')}>Begin a habit</Button>}>
          One small thing, done most days, changes a year.
        </Empty>
      )}
    </Panel>
  );
}

export function HabitLine({ on, date, diary, disabled }: { on: HabitOn; date: DateKey; diary: Diary; disabled?: boolean }) {
  const { habit, status, flexible, week } = on;
  // an earlier day tells the story as it stood that evening
  const streak = useMemo(() => streakOf(habit, diary.habitDays(habit.id), date < diary.today ? date : diary.today, diary.settings.weekStart), [habit, diary, date]);
  const now = date === diary.today;
  const times = habit.frequency.kind === 'weekly' ? habit.frequency.times : 0;
  const done = status === 'done';
  return (
    <li className="group flex items-center gap-3 py-2" style={tinted(habit.color)}>
      <span className="tint tint-ink grid size-9 shrink-0 place-items-center rounded-[11px]">
        <HabitIcon name={habit.icon} size={17} />
      </span>
      <span className="min-w-0 flex-1 leading-tight">
        <span className={cn('block truncate', done && 'text-ink-2')}>{habit.name}</span>
        <span className="t-note">
          {status === 'skipped' ? 'Skipped, and that is fine' : flexible ? `${week} of ${times} this week` : streak.current > 1 ? `${streak.current} ${streak.unit}s in a row` : done ? (now ? 'Done today' : 'Done') : date < diary.today ? 'Not marked' : now && streak.best > 1 ? 'A good day to begin again' : 'Ready when you are'}
        </span>
      </span>
      {!done && !disabled && (
        <Tip label={status === 'skipped' ? 'Undo skip' : now ? 'Skip today' : 'Skip this day'}>
          <button type="button" aria-label={status === 'skipped' ? `Undo skipping ${habit.name}` : `Skip ${habit.name}`} onClick={() => setHabit(habit.id, date, status === 'skipped' ? 'open' : 'skipped')} className={cn('grid size-8 place-items-center rounded-lg text-ink-3 transition hover:bg-well hover:text-ink', status !== 'skipped' && 'lg:opacity-0 lg:group-focus-within:opacity-100 lg:group-hover:opacity-100')}>
            <SkipForward size={15} strokeWidth={1.8} />
          </button>
        </Tip>
      )}
      <Tick checked={done} disabled={disabled} tint={habit.color} size={24} label={`${done ? 'Undo' : 'Complete'} ${habit.name}`} onChange={(v) => setHabit(habit.id, date, v ? 'done' : 'open')} />
    </li>
  );
}

export function WaterToday({ day }: { day: Day }) {
  const s = useSettings();
  const target = s.waterTarget;
  const left = target ? Math.max(0, target - day.water) : 0;
  return (
    <Panel i={5} title="Water" actions={<MoreLink to="/health/water">History</MoreLink>}>
      <div className="flex items-center gap-5">
        <WaterGlass ml={day.water} target={target} size={92} />
        <div className="min-w-0 flex-1">
          {target ? (
            <p className="text-[0.95rem]">
              <span className="t-figure text-[1.3rem]">{day.water.toLocaleString('en-US')}</span> <span className="t-label">of {target.toLocaleString('en-US')} ml</span>
              <span className="t-note mt-0.5 block">
                {Math.round((day.water / target) * 100)}%, {left ? `${left.toLocaleString('en-US')} ml remaining` : 'target reached'} <EditWaterTarget label="Edit" />
              </span>
            </p>
          ) : (
            <TargetPrompt water={day.water} />
          )}
          {day.date <= LAST_DAY && (
            <div className="mt-3">
              <WaterAdd date={day.date} compact />
            </div>
          )}
        </div>
      </div>
    </Panel>
  );
}
export function TargetPrompt({ water }: { water: number }) {
  return (
    <div className="text-[0.92rem]">
      {water > 0 && <span className="t-figure text-[1.3rem]">{water.toLocaleString('en-US')} ml</span>}
      <p className="t-label">
        Needs differ from person to person. Choose a daily target that suits you:{' '}
        {[1500, 2000, 2500, 3000].map((n) => (
          <button key={n} type="button" onClick={() => saveSettings({ waterTarget: n })} className="mt-1 mr-1.5 rounded-md bg-well px-2 py-0.5 font-mono text-[0.8rem] text-ink transition hover:bg-well-2">
            {(n / 1000).toFixed(1)} L
          </button>
        ))}
      </p>
    </div>
  );
}

export function MoodToday({ day }: { day: Day }) {
  const today = useDiary().today;
  return (
    <Panel i={6} title={day.date === today ? 'How are you?' : 'Mood'} actions={<MoreLink to="/health/mood">Mood calendar</MoreLink>}>
      <MoodPicker date={day.date} compact />
    </Panel>
  );
}

/** The month that has just ended, waiting to be read. */
export function MonthReady({ diary }: { diary: Diary }) {
  const review = rows<'monthly_reviews'>(diary.t.monthly_reviews).filter((r) => !r.seen).sort((a, b) => (a.month < b.month ? 1 : -1))[0];
  if (!review) return null;
  return (
    <Panel i={3}>
      <div className="flex items-start gap-4">
        <Mountain size={23} strokeWidth={1.4} className="mt-0.5 shrink-0 text-accent" aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="font-serif text-[1.08rem]">Your {monthName(review.month)} is ready</p>
          <p className="t-note">A month of becoming, gathered from what you recorded.</p>
          <Link to={`/review/monthly?date=${review.month}-01`} className="mt-3 inline-flex h-8 items-center rounded-control bg-accent px-3 text-[0.86rem] font-medium text-on-accent transition hover:brightness-110">
            Look back on it
          </Link>
        </div>
      </div>
    </Panel>
  );
}

/** Around the turn of a month that has no plan yet. It can be put off, and then stays away until the next one. */
export function MonthPrompt({ diary }: { diary: Diary }) {
  const [later, setLater] = useState(() => localStorage.getItem('daybook:reset-later'));
  const month = monthWaiting(diary);
  const started = useClock((c) => c.season !== 'before');
  if (!month || later === month) return null;
  const begun = started && month === monthOf(diary.today);
  return (
    <Panel i={3}>
      <div className="flex items-start gap-4">
        <Leaf size={22} strokeWidth={1.4} className="mt-0.5 shrink-0 text-accent" aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="font-serif text-[1.08rem]">{begun ? `${monthName(month)} has begun` : `${monthName(month)} is almost here`}</p>
          <p className="t-note">{month.endsWith('-01') ? 'Choose three things January is for.' : 'Close one month and choose three things for the next.'}</p>
          <div className="mt-3 flex gap-2">
            <Link to={`/reset/${month}`} className="inline-flex h-8 items-center rounded-control bg-well-2 px-3 text-[0.86rem] font-medium transition hover:bg-line">
              Open the reset
            </Link>
            <Button
              size="sm"
              onClick={() => {
                localStorage.setItem('daybook:reset-later', month);
                setLater(month);
              }}
            >
              Not this month
            </Button>
          </div>
        </div>
      </div>
    </Panel>
  );
}

export function SleepPrompt() {
  return (
    <Panel i={3}>
      <div className="flex items-center gap-4">
        <Moon size={24} strokeWidth={1.4} className="shrink-0 text-accent" aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="font-serif text-[1.08rem]">How did you sleep?</p>
          <p className="t-note">A few seconds now, a clearer picture later.</p>
        </div>
        <Button size="sm" onClick={() => createNew('health', { what: 'sleep' })}>
          Note the night
        </Button>
      </div>
    </Panel>
  );
}

/** The invitation to write. In the evening it moves to the top and asks for the day to be closed. */
export function WritingToday({ day, late }: { day: Day; late: boolean }) {
  const go = useNavigate();
  const { timeFormat } = useSettings();
  const hidden = useCovered();
  const entry = day.entries.filter((e) => e.type === 'daily').at(-1) ?? day.entries.at(-1);
  return (
    <Panel i={3} title={late ? 'Close the day' : 'Journal'} actions={<MoreLink to="/journal">Open journal</MoreLink>}>
      {entry ? (
        <Link to={`/journal/${entry.id}`} className="block rounded-lg">
          <p className="font-serif text-[1.12rem] leading-snug">{hidden ? 'Written today' : entry.title || 'Today, in your words'}</p>
          {!hidden && entry.text && <p className="mt-1.5 line-clamp-3 font-serif leading-relaxed text-ink-2">{excerpt(entry.text)}</p>}
          <p className="t-note mt-2">
            {entry.words} {entry.words === 1 ? 'word' : 'words'}, last touched at {clockTime(local(entry.updatedAt).time, timeFormat)}
          </p>
        </Link>
      ) : (
        <p className="font-serif text-[1.12rem] leading-relaxed text-ink-2 italic">{late ? 'What do you want to remember about today?' : 'Nothing written yet. A single line is a good start.'}</p>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        <Button variant={entry ? 'soft' : 'primary'} size="sm" icon={PenLine} onClick={() => go(entry ? `/journal/${entry.id}` : `/journal/new?date=${day.date}`)}>
          {entry ? 'Keep writing' : 'Write today\u2019s page'}
        </Button>
        {!entry && (
          <Button size="sm" onClick={() => openCapture('journal', { date: day.date })}>
            Just a line
          </Button>
        )}
        {late && (
          <Button size="sm" icon={Check} onClick={() => go('/review/daily')}>
            Review the day
          </Button>
        )}
      </div>
    </Panel>
  );
}

interface Soon {
  id: string;
  date: DateKey;
  title: string;
  detail: string;
  icon: LucideIcon;
  to: string;
}
/** The next fortnight: dates, deadlines, milestones and topics due for revision. */
export function ComingUp({ diary, from }: { diary: Diary; from: DateKey }) {
  const items = useMemo(() => {
    const until = addDays(from, 14);
    const out: Soon[] = [];
    const seen = new Set<string>();
    for (const d of range(addDays(from, 1), until).filter(inYear)) {
      for (const e of diary.eventsOn(d)) {
        if (seen.has(e.id) || e.done) continue;
        seen.add(e.id);
        out.push({ id: `${e.id}${d}`, date: d, title: e.title, detail: e.kind === 'birthday' ? 'Birthday' : e.kind === 'deadline' ? 'Deadline' : e.location || 'Event', icon: e.kind === 'birthday' ? Cake : e.kind === 'deadline' ? Flag : e.location ? MapPin : CalendarClock, to: `/calendar?view=day&date=${d}` });
      }
      for (const t of diary.tasksOn(d)) if (!t.repeats && !t.done && (t.task.priority === 'high' || t.task.priority === 'urgent')) out.push({ id: t.key, date: d, title: t.task.title, detail: 'Important task', icon: Flag, to: `/today/${d}` });
    }
    for (const m of rows<'goal_milestones'>(diary.t.goal_milestones)) if (!m.done && m.dueDate && m.dueDate > from && m.dueDate <= until) out.push({ id: m.id, date: m.dueDate, title: m.title, detail: 'Milestone', icon: Target, to: `/goals/${m.goalId}` });
    for (const g of rows<'goals'>(diary.t.goals)) if (g.status === 'active' && g.targetDate > from && g.targetDate <= until) out.push({ id: g.id, date: g.targetDate, title: g.title, detail: 'Goal target', icon: Target, to: `/goals/${g.id}` });
    for (const t of rows<'placement_topics'>(diary.t.placement_topics)) if (t.reviseOn && t.reviseOn >= from && t.reviseOn <= until) out.push({ id: t.id, date: t.reviseOn, title: `Revise ${t.name}`, detail: 'Placement', icon: t.track === 'dsa' ? Repeat : GraduationCap, to: `/placement/${t.track}?topic=${t.id}` });
    return out.sort((a, b) => (a.date < b.date ? -1 : 1)).slice(0, 6);
  }, [diary, from]);
  if (!items.length) return null;
  return (
    <Panel i={5} title="Coming up" actions={<MoreLink to="/calendar">Calendar</MoreLink>}>
      <ul className="-my-1.5">
        {items.map((s) => (
          <li key={s.id}>
            <Link to={s.to} className="flex items-center gap-3 rounded-lg py-2 transition hover:text-accent">
              <s.icon size={16} strokeWidth={1.7} className="shrink-0 text-ink-3" aria-hidden />
              <span className="min-w-0 flex-1 truncate">{s.title}</span>
              <span className="t-note shrink-0" title={s.detail}>
                {relativeDay(s.date, diary.today) === 'Tomorrow' ? 'tomorrow' : daysAway(s.date, diary.today)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
