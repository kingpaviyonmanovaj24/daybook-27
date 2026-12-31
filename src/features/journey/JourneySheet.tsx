import { Check, CircleDot, Flag, Mountain, Trophy } from 'lucide-react';
import { useMemo, type ReactNode } from 'react';
import { Link } from 'react-router';
import { useJourneySheet } from './state';
import { showMode, useLook } from '../../scene/look';
import { useDiary } from '../../logic/diary';
import { dayJourney, projectedFinish, STAGES, yearJourney, yearShares, type Waypoint } from '../../logic/journey';
import { rows } from '../../data/store';
import { HORIZON } from '../../data/constants';
import { local } from '../../lib/clock';
import { clockTime, longDate, mediumDate, plainDate } from '../../lib/dates';
import { createNew } from '../capture/capture';
import { Button } from '../../ui/button';
import { cn } from '../../ui/cn';
import { Bar, Empty, Fold } from '../../ui/display';
import { Segmented } from '../../ui/forms';
import { Sheet } from '../../ui/overlay';

/** What lies behind the climber's position. Opens beside the mountain so both can be seen at once. */
export function JourneySheet() {
  const open = useJourneySheet((s) => s.open);
  const mode = useLook((l) => l.mode);
  const diary = useDiary();
  const journey = useMemo(() => (mode === 'day' ? dayJourney(diary, diary.today) : yearJourney(diary)), [diary, mode]);
  const close = () => useJourneySheet.setState({ open: false });
  const stage = STAGES[journey.stage];
  return (
    <Sheet
      side="left"
      open={open}
      onOpenChange={(o) => useJourneySheet.setState({ open: o })}
      title={mode === 'day' ? 'Today\u2019s climb' : 'The climb of 2027'}
      description={mode === 'day' ? 'Resets each morning. Every task and habit is one step.' : 'Grows all year. Every goal is part of the mountain.'}
      header={<Segmented value={mode} onChange={(m) => void showMode(m)} label="Which mountain" className="mt-4 w-full" options={[{ id: 'day', label: 'Today' }, { id: 'year', label: '2027' }]} />}
    >
      <div className="border-b pb-6">
        <p className="flex items-end gap-3">
          <span className="t-figure text-[3.4rem] leading-[0.9]">{journey.percent}</span>
          <span className="t-figure pb-0.5 text-[1.3rem] text-ink-3">%</span>
          <span className="pb-1 pl-1 font-serif text-[1.12rem] leading-tight">{journey.empty ? 'At the trailhead' : stage.name}</span>
        </p>
        <Bar value={journey.progress} label="Progress" thick className="mt-4" />
        <Finish mode={mode} progress={journey.progress} />
      </div>

      {journey.empty ? (
        <Empty
          icon={Mountain}
          title={mode === 'day' ? 'Nothing to climb yet' : 'This mountain is waiting for a goal'}
          action={
            <Button variant="primary" size="sm" onClick={() => (close(), createNew(mode === 'day' ? 'task' : 'goal'))}>
              {mode === 'day' ? 'Plan a task' : 'Set a goal'}
            </Button>
          }
        >
          {mode === 'day' ? 'Plan a task or begin a habit and the path appears.' : 'Goals and their milestones decide how high the climber goes.'}
        </Empty>
      ) : (
        <>
          {journey.current && (
            <Section title={mode === 'day' ? 'Next step' : 'Current milestone'}>
              <Point p={journey.current} state="current" onGo={close} />
            </Section>
          )}
          {journey.remaining.length > 0 && (
            <Section title="Still ahead" count={journey.remaining.length}>
              <List points={journey.remaining} state="ahead" onGo={close} />
            </Section>
          )}
          {journey.done.length > 0 && (
            <Section title={mode === 'day' ? 'Behind you' : 'Milestones reached'} count={journey.done.length}>
              <List points={journey.done.slice().reverse()} state="done" onGo={close} />
            </Section>
          )}
        </>
      )}
      {mode === 'year' && <YearDetail onGo={close} />}
      <div className="mt-6 border-t pt-4">
        <Fold summary="How this is worked out">
          <p className="t-label leading-relaxed">
            {mode === 'day'
              ? 'Each task planned for today, each habit due today and each one-day goal is one equal step. The climber stands at the share of steps you have finished. Skipped ones stay behind as steps not taken, and flexible habits count only once done.'
              : 'Each goal takes up part of the mountain: daily goals weigh 1, weekly 2, monthly 4, quarterly 8 and yearly 12. A goal moves the climber by its own progress, which comes from its milestones and linked tasks. Adding a goal makes the mountain taller, so the percentage can dip.'}
          </p>
        </Fold>
      </div>
    </Sheet>
  );
}

function Finish({ mode, progress }: { mode: 'day' | 'year'; progress: number }) {
  const diary = useDiary();
  if (mode === 'day') {
    if (progress < 1) return null;
    const last = diary.day(diary.today).tasks.map((t) => t.completedAt).filter((x): x is string => !!x).sort().at(-1);
    return <p className="t-label mt-3">Summit reached{last ? ` at ${clockTime(local(last).time, diary.settings.timeFormat)}` : ''}.</p>;
  }
  const goals = yearShares(diary);
  if (!goals.length) return null;
  const target = goals.map((g) => g.goal.targetDate).sort().at(-1)!;
  const pace = projectedFinish(progress, diary.today);
  return (
    <p className="t-label mt-3 leading-relaxed">
      Your goals are due by {plainDate(target)}.
      {progress >= 1 ? ' All of them are done.' : pace ? (pace.late ? ' At the pace so far, they would run past the end of the year.' : ` At the pace so far, you would finish around ${plainDate(pace.date)}.`) : ''}
    </p>
  );
}

function YearDetail({ onGo }: { onGo: () => void }) {
  const diary = useDiary();
  const shares = yearShares(diary);
  const wins = rows<'achievements'>(diary.t.achievements).filter((a) => a.kind === 'achievement' || a.kind === 'personal').sort((a, b) => (a.date < b.date ? 1 : -1));
  return (
    <>
      {shares.length > 0 && (
        <Section title="What the mountain is made of">
          <ul className="space-y-3.5">
            {shares.map(({ goal, progress, share }) => (
              <li key={goal.id}>
                <Link to={`/goals/${goal.id}`} onClick={onGo} className="block rounded-lg">
                  <span className="flex items-baseline justify-between gap-3">
                    <span className="min-w-0 truncate">{goal.title}</span>
                    <span className="t-figure shrink-0 text-[0.84rem]">{progress.percent}%</span>
                  </span>
                  <Bar value={progress.value} label={goal.title} className="mt-1.5" />
                  <span className="t-note mt-1 block">
                    {HORIZON[goal.horizon].label} goal, {Math.round(share * 100)}% of the mountain, due {mediumDate(goal.targetDate)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      )}
      <Section title="Achievements" count={wins.length || undefined}>
        {wins.length ? (
          <ul className="space-y-2.5">
            {wins.slice(0, 8).map((a) => (
              <li key={a.id} className="flex items-start gap-3">
                <Trophy size={15} strokeWidth={1.7} className="mt-1 shrink-0 text-accent" aria-hidden />
                <span className="min-w-0 flex-1">
                  {a.title}
                  <span className="t-note block">{longDate(a.date)}</span>
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="t-label">
            Record the ones you are proud of in the{' '}
            <Link to="/review/yearly" onClick={onGo} className="underline underline-offset-2">
              yearly review
            </Link>
            .
          </p>
        )}
      </Section>
    </>
  );
}

const Section = ({ title, count, children }: { title: string; count?: number; children: ReactNode }) => (
  <section className="mt-6">
    <h3 className="t-label mb-2 flex items-baseline justify-between font-medium">
      {title}
      {count !== undefined && <span className="t-figure text-[0.8rem] text-ink-3">{count}</span>}
    </h3>
    {children}
  </section>
);
function List({ points, state, onGo }: { points: Waypoint[]; state: 'ahead' | 'done'; onGo: () => void }) {
  const first = points.slice(0, 6);
  const rest = points.slice(6);
  return (
    <>
      {first.map((p) => (
        <Point key={p.id} p={p} state={state} onGo={onGo} />
      ))}
      {rest.length > 0 && (
        <Fold summary={`${rest.length} more`}>
          {rest.map((p) => (
            <Point key={p.id} p={p} state={state} onGo={onGo} />
          ))}
        </Fold>
      )}
    </>
  );
}
function Point({ p, state, onGo }: { p: Waypoint; state: 'current' | 'ahead' | 'done'; onGo: () => void }) {
  const Icon = state === 'done' ? Check : state === 'current' ? CircleDot : Flag;
  return (
    <Link to={p.to ?? '/today'} onClick={onGo} className="flex items-start gap-3 rounded-lg py-2 transition hover:text-accent">
      <Icon size={15} strokeWidth={2} className={cn('mt-1 shrink-0', state === 'ahead' ? 'text-ink-3' : 'text-accent')} aria-hidden />
      <span className="min-w-0 flex-1">
        <span className={cn('block', state === 'done' && 'text-ink-2')}>{p.title}</span>
        <span className="t-note">
          {p.kind}
          {p.value > 0 && p.value < 1 ? `, ${Math.floor(p.value * 100)}% there` : ''}
        </span>
      </span>
    </Link>
  );
}
