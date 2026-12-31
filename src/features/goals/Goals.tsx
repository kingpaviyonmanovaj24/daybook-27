import { Archive, Plus, Target } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { createNew } from '../capture/capture';
import { openJourney } from '../journey/state';
import { rows } from '../../data/store';
import { GOAL_AREA, GOAL_AREAS, GOAL_STATUS, HORIZONS } from '../../data/constants';
import { useDiary, type Diary } from '../../logic/diary';
import { expectedBy, goalProgress, type GoalProgress } from '../../logic/goals';
import { stageAt, STAGES, yearJourney } from '../../logic/journey';
import { daysAway, mediumDate } from '../../lib/dates';
import type { Goal, GoalArea, Horizon } from '../../data/types';
import { Button } from '../../ui/button';
import { cn, step } from '../../ui/cn';
import { CoverArt } from '../../ui/Cover';
import { Bar, Empty, Fold, PageHeader } from '../../ui/display';
import { Chip } from '../../ui/forms';

/** Every goal as a view of the place it leads to, grouped by how far away it is. */
export default function Goals() {
  const diary = useDiary();
  const [area, setArea] = useState<GoalArea | null>(null);
  useEffect(() => {
    document.title = 'Goals \u00b7 DAYBOOK 2027';
  }, []);
  const goals = useMemo(() => rows<'goals'>(diary.t.goals).slice().sort((a, b) => a.order - b.order), [diary]);
  const used = GOAL_AREAS.filter((a) => goals.some((g) => g.area === a.id));
  const open = goals.filter((g) => (g.status === 'active' || g.status === 'paused') && (!area || g.area === area));
  const reached = goals.filter((g) => g.status === 'completed' && (!area || g.area === area));
  const archived = goals.filter((g) => g.status === 'archived' && (!area || g.area === area));
  const year = useMemo(() => yearJourney(diary), [diary]);

  return (
    <>
      <PageHeader title="Goals" lead={goals.length ? 'What you are walking towards. Progress comes from milestones and finished tasks, nothing else.' : 'Name what you are walking towards, then break it into steps small enough to start.'}>
        <Button variant="primary" icon={Plus} onClick={() => createNew('goal')}>
          New goal
        </Button>
      </PageHeader>

      {!goals.length ? (
        <div className="glass rise">
          <Empty
            icon={Target}
            title="The mountain is waiting for a name"
            action={
              <>
                <Button variant="primary" onClick={() => createNew('goal')}>
                  Set a yearly goal
                </Button>
                <Button onClick={() => createNew('goal', { horizon: 'weekly' })}>Start with this week</Button>
              </>
            }
          >
            Goals can last a day, a week, a month, a quarter or the whole year. Each one becomes part of the climb.
          </Empty>
        </div>
      ) : (
        <>
          <button type="button" onClick={() => openJourney('year')} className="glass rise mb-6 flex w-full flex-wrap items-center gap-x-8 gap-y-4 px-6 py-5 text-left transition hover:brightness-[1.03]" style={step(1)}>
            <span className="flex items-baseline gap-1">
              <span className="t-figure text-[2.5rem] leading-none">{year.percent}</span>
              <span className="t-figure text-[1.1rem] text-ink-3">%</span>
            </span>
            <span className="min-w-52 flex-1">
              <span className="flex items-baseline justify-between gap-4">
                <span className="font-serif text-[1.12rem]">{STAGES[stageAt(year.percent)].name}</span>
                <span className="t-note">
                  {year.done.length} of {year.waypoints.length} milestones
                </span>
              </span>
              <Bar value={year.progress} label="The climb of 2027" className="mt-2.5" thick />
            </span>
            <span className="t-label underline decoration-line underline-offset-4">See the climb</span>
          </button>

          {used.length > 1 && (
            <div className="rise mb-6 flex flex-wrap gap-1.5" style={step(2)} role="group" aria-label="Area of life">
              <span className="glass flex flex-wrap gap-1 rounded-[20px] p-1.5">
                <Chip on={!area} onClick={() => setArea(null)} className="!border-transparent">
                  Everything
                </Chip>
                {used.map((a) => (
                  <Chip key={a.id} on={area === a.id} onClick={() => setArea(area === a.id ? null : a.id)} className="!border-transparent">
                    {a.label}
                  </Chip>
                ))}
              </span>
            </div>
          )}

          {HORIZONS.slice().reverse().map((h, i) => {
            const list = open.filter((g) => g.horizon === h.id);
            if (!list.length) return null;
            return (
              <section key={h.id} className="mb-9" aria-label={h.long}>
                <Heading title={h.long} horizon={h.id} count={list.length} />
                <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                  {list.map((g, n) => (
                    <GoalCard key={g.id} goal={g} diary={diary} i={i + n + 2} />
                  ))}
                </div>
              </section>
            );
          })}
          {!open.length && (
            <div className="glass rise mb-9">
              <Empty small title={area ? `No open goals in ${GOAL_AREA[area].label.toLowerCase()}` : 'Nothing open right now'} action={<Button size="sm" onClick={() => createNew('goal', area ? { area } : {})}>Set one</Button>}>
                {reached.length ? 'Everything you set is done. What comes next?' : 'Paused and finished goals are kept below.'}
              </Empty>
            </div>
          )}
          {reached.length > 0 && (
            <section className="mb-9" aria-label="Reached">
              <h2 className="rise mb-3 font-serif text-[1.35rem] font-medium text-sky-ink">Reached</h2>
              <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                {reached.map((g, n) => (
                  <GoalCard key={g.id} goal={g} diary={diary} i={n + 4} />
                ))}
              </div>
            </section>
          )}
          {archived.length > 0 && (
            <div className="glass rise px-5 py-3.5">
              <Fold
                summary={
                  <span className="flex items-center gap-2">
                    <Archive size={15} aria-hidden /> {archived.length} archived
                  </span>
                }
              >
                <ul className="divide-y">
                  {archived.map((g) => (
                    <li key={g.id}>
                      <Link to={`/goals/${g.id}`} className="flex items-baseline justify-between gap-4 rounded-md py-2 hover:text-accent">
                        <span className="truncate">{g.title}</span>
                        <span className="t-note shrink-0">{goalProgress(diary, g).percent}% when archived</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </Fold>
            </div>
          )}
        </>
      )}
    </>
  );
}

const Heading = ({ title, horizon, count }: { title: string; horizon: Horizon; count: number }) => (
  <div className="rise mb-3 flex items-center gap-3 text-sky-ink">
    <h2 className="font-serif text-[1.35rem] font-medium">{title}</h2>
    <span className="t-figure text-[0.85rem] text-sky-ink-2">{count}</span>
    <button type="button" aria-label={`New goal, ${title.toLowerCase()}`} onClick={() => createNew('goal', { horizon })} className="ml-auto grid size-8 place-items-center rounded-control transition hover:bg-well-2">
      <Plus size={17} strokeWidth={1.7} />
    </button>
  </div>
);

/** How the goal stands against its own calendar, in words that never scold. */
export function pace(goal: Goal, p: GoalProgress, today: string): string {
  if (goal.status === 'completed') return goal.completedOn ? `Reached ${mediumDate(goal.completedOn)}` : 'Reached';
  if (goal.status === 'paused') return 'Paused';
  if (goal.targetDate < today) return 'Past its date. Move it, or finish it gently.';
  if (p.unmeasured) return 'Add a milestone to start measuring';
  if (goal.startDate > today) return `Begins ${daysAway(goal.startDate, today)}`;
  const gap = p.value - expectedBy(goal, today);
  if (gap >= 0.08) return 'Ahead of schedule';
  if (gap > -0.12) return 'On its way';
  return 'Room to pick up again';
}

function GoalCard({ goal, diary, i }: { goal: Goal; diary: Diary; i: number }) {
  const p = useMemo(() => goalProgress(diary, goal), [diary, goal]);
  const done = goal.status === 'completed';
  const next = p.milestones.find((m) => !m.done);
  return (
    <Link to={`/goals/${goal.id}`} className={cn('glass rise group block overflow-hidden transition-[transform,box-shadow] duration-300 ease-out-soft hover:-translate-y-0.5', goal.status === 'paused' && 'opacity-80')} style={step(Math.min(i, 9))}>
      <div className="relative h-32 overflow-hidden">
        <CoverArt coverId={goal.coverId} cover={goal.cover} seed={goal.id} className="transition-transform duration-700 ease-out-soft group-hover:scale-[1.035]" />
        <span className="absolute top-3 left-3 rounded-md bg-black/38 px-2 py-0.5 text-[0.76rem] text-white backdrop-blur-sm">{GOAL_AREA[goal.area].label}</span>
      </div>
      <div className="px-5 pt-4 pb-5">
        <h3 className="line-clamp-2 min-h-[1.35em] font-serif text-[1.2rem] leading-snug font-medium">{goal.title}</h3>
        <div className="mt-3 flex items-center gap-3">
          <Bar value={p.value} label={`Progress of ${goal.title}`} className="flex-1" />
          <span className="t-figure text-[0.95rem]">{p.percent}%</span>
        </div>
        <p className="t-note mt-2.5 flex justify-between gap-3">
          <span>{pace(goal, p, diary.today)}</span>
          {!done && <span className="shrink-0">{mediumDate(goal.targetDate)}</span>}
        </p>
        {!done && next && (
          <p className="mt-3 truncate border-t pt-3 text-[0.88rem] text-ink-2">
            <span className="text-ink-3">Next:</span> {next.title}
          </p>
        )}
        {goal.status === 'paused' && !next && <p className="t-note mt-2">{GOAL_STATUS.paused}</p>}
      </div>
    </Link>
  );
}
