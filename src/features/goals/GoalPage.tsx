import { Archive, ArrowDown, ArrowLeft, ArrowUp, CalendarClock, CirclePause, CirclePlay, Ellipsis, Flag, Images, ListPlus, Pencil, Plus, Repeat, Trash2, Trophy } from 'lucide-react';
import { useEffect, useMemo, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { pace } from './Goals';
import { Profile } from './Profile';
import { createNew, edit } from '../capture/capture';
import { TaskRow } from '../today/TaskRow';
import { deleteGoal, setGoalStatus, setMilestone, setStep } from '../../logic/actions';
import { habitRate, isArchived, streakOf } from '../../logic/habits';
import { goalProgress, toPercent } from '../../logic/goals';
import { useDiary, type Diary } from '../../logic/diary';
import { newId, patch, put, remove, rows, write } from '../../data/store';
import { GOAL_AREA, GOAL_STATUS, HORIZON, PRIORITY } from '../../data/constants';
import { daysAway, diffDays, longDate, mediumDate } from '../../lib/dates';
import { describeRecurrence } from '../../lib/recurrence';
import type { Goal, Milestone } from '../../data/types';
import { Button } from '../../ui/button';
import { cn, tinted } from '../../ui/cn';
import { CoverArt } from '../../ui/Cover';
import { DateChip } from '../../ui/dates';
import { Empty, Panel, Tag } from '../../ui/display';
import { AddLine, DraftText, InlineText, Tick } from '../../ui/forms';
import { HabitIcon } from '../../ui/habitIcons';
import { ask, Menu } from '../../ui/overlay';
import { toast, toastUndo } from '../../ui/toast';

export default function GoalPage() {
  const { id } = useParams();
  const diary = useDiary();
  const go = useNavigate();
  const goal = id ? (diary.t.goals[id] as Goal | undefined) : undefined;
  useEffect(() => {
    document.title = `${goal?.title ?? 'Goal'} \u00b7 DAYBOOK 2027`;
  }, [goal?.title]);
  const p = useMemo(() => (goal ? goalProgress(diary, goal) : null), [diary, goal]);
  if (!goal || !p)
    return (
      <div className="glass mx-auto mt-20 max-w-lg">
        <Empty title="This goal is not here" action={<Button onClick={() => go('/goals')}>See all goals</Button>}>
          It may have been deleted, or the address is incomplete.
        </Empty>
      </div>
    );

  const done = goal.status === 'completed';
  const left = diffDays(diary.today, goal.targetDate);
  const cards = rows<'vision_board_items'>(diary.t.vision_board_items).filter((v) => v.goalId === goal.id);
  const finish = async () => {
    const open = p.milestones.filter((m) => !m.done).length;
    if (open && !(await ask({ title: 'Mark this goal as reached?', body: `${open} ${open === 1 ? 'milestone is' : 'milestones are'} still open. They will stay as they are.`, confirm: 'Reached' }))) return;
    setGoalStatus(goal, 'completed');
    toast(`Reached: ${goal.title}`, { kind: 'milestone', action: { label: 'Undo', run: () => setGoalStatus(goal, goal.status) } });
  };
  const drop = async () => {
    if (!(await ask({ title: `Delete \u201c${goal.title}\u201d?`, body: 'Its milestones go too. Linked tasks and habits stay.', confirm: 'Delete', danger: true }))) return;
    const undo = deleteGoal(goal);
    go('/goals');
    toastUndo('Goal deleted', undo);
  };

  return (
    <article>
      <Link to="/goals" className="rise mt-[4.3rem] mb-4 inline-flex items-center gap-2 rounded-md text-[0.92rem] text-sky-ink-2 hover:text-sky-ink lg:mt-6">
        <ArrowLeft size={16} aria-hidden /> All goals
      </Link>
      <header className="glass rise overflow-hidden">
        <div className="relative h-44 overflow-hidden sm:h-60">
          <CoverArt coverId={goal.coverId} cover={goal.cover} seed={goal.id} />
          <div className="absolute inset-0 bg-gradient-to-t from-black/62 via-black/12 to-black/5" />
          <div className="absolute inset-x-0 bottom-0 flex items-end gap-4 px-6 pb-5 sm:px-8 sm:pb-6">
            <div className="min-w-0 flex-1 text-white">
              <p className="text-[0.88rem] opacity-90">
                {HORIZON[goal.horizon].label} goal, {GOAL_AREA[goal.area].label.toLowerCase()}
              </p>
              <h1 className="mt-1 font-serif text-[clamp(1.6rem,1.2rem+1.6vw,2.5rem)] leading-tight font-medium">{goal.title}</h1>
            </div>
            <Menu
              trigger={
                <button type="button" aria-label="Goal options" className="grid size-10 shrink-0 place-items-center rounded-control bg-black/35 text-white backdrop-blur-sm transition hover:bg-black/50">
                  <Ellipsis size={19} />
                </button>
              }
              items={[
                { label: 'Edit goal', icon: Pencil, onSelect: () => edit('goal', goal) },
                goal.status === 'paused' ? { label: 'Resume', icon: CirclePlay, onSelect: () => setGoalStatus(goal, 'active') } : goal.status === 'active' && { label: 'Pause', icon: CirclePause, onSelect: () => setGoalStatus(goal, 'paused') },
                goal.status === 'archived' ? { label: 'Bring back', icon: CirclePlay, onSelect: () => setGoalStatus(goal, 'active') } : { label: 'Archive', icon: Archive, onSelect: () => (setGoalStatus(goal, 'archived'), toastUndo('Goal archived', () => setGoalStatus(goal, goal.status))) },
                { label: 'Delete', icon: Trash2, danger: true, divider: true, onSelect: () => void drop() },
              ]}
            />
          </div>
        </div>
        <div className="grid items-center gap-x-10 gap-y-5 px-6 py-6 sm:px-8 lg:grid-cols-[15rem_1fr]">
          <div>
            <p className="flex items-baseline gap-1">
              <span className="t-figure text-[3.3rem] leading-none">{p.percent}</span>
              <span className="t-figure text-[1.3rem] text-ink-3">%</span>
            </p>
            <p className="mt-2.5">{pace(goal, p, diary.today)}</p>
            <p className="t-label mt-1">
              {done ? `Set for ${mediumDate(goal.targetDate)}` : `${longDate(goal.targetDate)}${left > 1 ? `, ${left} days left` : `, ${daysAway(goal.targetDate, diary.today)}`}`}
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              {done ? (
                <Button size="sm" onClick={() => setGoalStatus(goal, 'active')}>
                  Reopen
                </Button>
              ) : (
                <Button size="sm" variant={p.value >= 0.99 || (p.units.length > 0 && p.units.every((u) => u.done)) ? 'primary' : 'soft'} icon={Trophy} onClick={() => void finish()}>
                  Mark as reached
                </Button>
              )}
              <Button size="sm" variant="ghost" icon={Pencil} onClick={() => edit('goal', goal)}>
                Edit
              </Button>
            </div>
          </div>
          {p.units.length ? <Profile units={p.units} value={p.value} /> : <p className="font-serif text-[1.08rem] leading-relaxed text-ink-2 italic">Nothing to measure yet. Add the first milestone below, or link a task, and the slope will take shape.</p>}
        </div>
      </header>

      <div className="mt-5 grid items-start gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] [&>*]:min-w-0">
        <div className="grid gap-5">
          <Milestones goal={goal} list={p.milestones} diary={diary} values={Object.fromEntries(p.units.map((u) => [u.id, u.value]))} />
          <LinkedTasks goal={goal} diary={diary} />
        </div>
        <div className="grid gap-5">
          <Panel title="Why it matters" i={3}>
            <DraftText bare minRows={2} saved={goal.description} onSave={(description) => patch('goals', goal.id, { description })} placeholder="The reason you will still believe in on a hard day" aria-label="Why it matters" className="font-serif text-[1.08rem] leading-relaxed" />
          </Panel>
          <Panel title="Details" i={4}>
            <dl className="space-y-2.5 text-[0.93rem]">
              <Row label="Status">
                <Tag tint={done ? 'sage' : goal.status === 'active' ? 'blue' : 'stone'}>{GOAL_STATUS[goal.status]}</Tag>
              </Row>
              <Row label="Priority">{PRIORITY[goal.priority].label}</Row>
              <Row label="Began">{mediumDate(goal.startDate)}</Row>
              <Row label="Target">{mediumDate(goal.targetDate)}</Row>
              {goal.completedOn && <Row label="Reached">{mediumDate(goal.completedOn)}</Row>}
            </dl>
          </Panel>
          <Habits goal={goal} diary={diary} />
          {cards.length > 0 && (
            <Link to="/vision" className="glass rise flex items-center gap-3 px-5 py-4 transition hover:brightness-[1.03]">
              <Images size={18} strokeWidth={1.6} className="text-accent" aria-hidden /> {cards.length === 1 ? 'A card' : `${cards.length} cards`} on your vision board
            </Link>
          )}
          <Panel title="Notes" i={6}>
            <DraftText bare minRows={4} saved={goal.notes} onSave={(notes) => patch('goals', goal.id, { notes })} placeholder="Ideas, links, what you are learning along the way" aria-label="Notes" className="leading-relaxed" />
          </Panel>
        </div>
      </div>
    </article>
  );
}

const Row = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="flex items-center justify-between gap-4">
    <dt className="text-ink-2">{label}</dt>
    <dd>{children}</dd>
  </div>
);

function Milestones({ goal, list, diary, values }: { goal: Goal; list: Milestone[]; diary: Diary; values: Record<string, number> }) {
  const add = (title: string) => put('goal_milestones', { goalId: goal.id, title, dueDate: null, done: false, completedOn: null, steps: [], order: (list.at(-1)?.order ?? -1) + 1 });
  const swap = (a: Milestone, b: Milestone | undefined) => {
    if (b) write([{ table: 'goal_milestones', put: [{ ...a, order: b.order }, { ...b, order: a.order }] }]);
  };
  const reached = list.filter((m) => m.done).length;
  const celebrate = (m: Milestone) => {
    const last = reached + 1 === list.length;
    toast(last ? 'Every milestone is reached' : `Reached: ${m.title}`, { kind: 'milestone', detail: last ? 'Mark the goal as reached when it feels finished.' : `${reached + 1} of ${list.length} on the way up` });
  };
  return (
    <Panel title="Milestones" note={list.length ? `${reached} of ${list.length} reached` : 'Progress is the average of these.'} i={2}>
      <ol>
        {list.map((m, i) => {
          const tasks = rows<'tasks'>(diary.t.tasks).filter((t) => t.milestoneId === m.id);
          const part = values[m.id] ?? 0;
          return (
            <li key={m.id} className="border-b py-3.5 first:pt-0 last:border-b-0">
              <div className="flex items-start gap-3.5">
                <span className="mt-0.5">
                  <Tick
                    checked={m.done}
                    size={23}
                    label={`${m.done ? 'Reopen' : 'Reach'} milestone ${m.title}`}
                    onChange={(v) => {
                      setMilestone(m, v);
                      if (v) celebrate(m);
                    }}
                  />
                </span>
                <div className="min-w-0 flex-1">
                  <InlineText saved={m.title} onSave={(title) => patch('goal_milestones', m.id, { title })} label={`Milestone ${i + 1}`} className={cn('text-[1.02rem] leading-snug', m.done && 'text-ink-2')} />
                  <div className="mt-1 -ml-1.5 flex flex-wrap items-center gap-x-1.5 text-[0.8rem] text-ink-3">
                    {m.done && m.completedOn ? <span className="px-1.5">Reached {mediumDate(m.completedOn)}</span> : <DateChip value={m.dueDate} onChange={(dueDate) => patch('goal_milestones', m.id, { dueDate })} label="Due date" prefix="Due " />}
                    {!m.done && part > 0 && <span className="t-figure px-1.5">{toPercent(part)}% there</span>}
                    {tasks.length > 0 && (
                      <span className="px-1.5">
                        {tasks.length} linked {tasks.length === 1 ? 'task' : 'tasks'}
                      </span>
                    )}
                  </div>
                  <ul className="mt-1.5">
                    {m.steps.map((s) => (
                      <li key={s.id} className="group/step flex items-start gap-2.5 py-1">
                        <span className="mt-0.5">
                          <Tick
                            square
                            size={17}
                            checked={s.done}
                            label={`${s.done ? 'Reopen' : 'Complete'} ${s.text}`}
                            onChange={(v) => {
                              if (setStep(m, s.id, v).finished) celebrate(m);
                            }}
                          />
                        </span>
                        <InlineText saved={s.text} label="Step" onSave={(text) => patch('goal_milestones', m.id, { steps: m.steps.map((x) => (x.id === s.id ? { ...x, text } : x)) })} className={cn('min-w-0 flex-1 text-[0.93rem]', s.done && 'text-ink-3 line-through')} />
                        <button
                          type="button"
                          aria-label={`Remove step ${s.text}`}
                          onClick={() => {
                            patch('goal_milestones', m.id, { steps: m.steps.filter((x) => x.id !== s.id) });
                            toastUndo('Step removed', () => void patch('goal_milestones', m.id, { steps: m.steps }));
                          }}
                          className="grid size-6 shrink-0 place-items-center rounded-md text-ink-3 transition hover:text-danger lg:opacity-0 lg:group-focus-within/step:opacity-100 lg:group-hover/step:opacity-100"
                        >
                          <Trash2 size={13} strokeWidth={1.7} />
                        </button>
                      </li>
                    ))}
                  </ul>
                  {!m.done && <AddLine placeholder="Add a step" label={`Add a step to ${m.title}`} onAdd={(text) => patch('goal_milestones', m.id, { steps: [...m.steps, { id: newId(), text, done: false }] })} className="text-[0.9rem]" />}
                </div>
                <Menu
                  trigger={
                    <button type="button" aria-label={`More for ${m.title}`} className="grid size-8 shrink-0 place-items-center rounded-control text-ink-3 transition hover:bg-well hover:text-ink data-[state=open]:bg-well">
                      <Ellipsis size={17} />
                    </button>
                  }
                  items={[
                    { label: 'Plan a task for it', icon: ListPlus, onSelect: () => createNew('task', { goalId: goal.id, milestoneId: m.id, category: goal.area === 'career' ? 'placement' : 'personal' }) },
                    i > 0 && { label: 'Move up', icon: ArrowUp, onSelect: () => swap(m, list[i - 1]) },
                    i < list.length - 1 && { label: 'Move down', icon: ArrowDown, onSelect: () => swap(m, list[i + 1]) },
                    {
                      label: 'Delete', icon: Trash2, danger: true, divider: true,
                      onSelect: async () => {
                        if (await ask({ title: 'Delete this milestone?', body: m.title, confirm: 'Delete', danger: true })) toastUndo('Milestone deleted', remove('goal_milestones', m.id));
                      },
                    },
                  ]}
                />
              </div>
            </li>
          );
        })}
      </ol>
      <div className={cn(list.length > 0 && 'border-t pt-3')}>
        <AddLine placeholder={list.length ? 'Add another milestone' : 'What is the first real step?'} onAdd={add} />
      </div>
    </Panel>
  );
}

function LinkedTasks({ goal, diary }: { goal: Goal; diary: Diary }) {
  const tasks = rows<'tasks'>(diary.t.tasks).filter((t) => t.goalId === goal.id).sort((a, b) => (a.date < b.date ? 1 : -1));
  const once = tasks.filter((t) => !t.repeat);
  const repeating = tasks.filter((t) => t.repeat);
  return (
    <Panel
      title="Linked tasks"
      note={tasks.length ? undefined : 'Tasks from any day can count towards this goal.'}
      i={4}
      actions={
        <Button size="sm" icon={Plus} onClick={() => createNew('task', { goalId: goal.id, category: goal.area === 'career' ? 'placement' : 'personal' })}>
          Task
        </Button>
      }
    >
      {tasks.length ? (
        <ul className="-my-1.5">
          {repeating.map((t) => {
            const done = Object.values(diary.t.task_occurrences).filter((o) => o.taskId === t.id && o.done).length;
            return (
              <li key={t.id} className="flex items-center gap-3 py-2.5">
                <Repeat size={17} strokeWidth={1.7} className="mx-0.5 shrink-0 text-ink-3" aria-hidden />
                <button type="button" onClick={() => edit('task', t)} className="min-w-0 flex-1 rounded-md text-left">
                  {t.title}
                  <span className="t-note block">
                    {describeRecurrence(t.repeat, t.date)}, done {done} {done === 1 ? 'time' : 'times'}
                  </span>
                </button>
              </li>
            );
          })}
          {once.map((t) => (
            <TaskRow key={t.id} item={{ key: t.id, task: t, date: t.date, done: t.done, completedAt: t.completedAt, repeats: false }} showDate />
          ))}
        </ul>
      ) : (
        <p className="t-label flex items-center gap-2.5">
          <CalendarClock size={16} aria-hidden /> Plan one for tomorrow and the goal moves with it.
        </p>
      )}
    </Panel>
  );
}

function Habits({ goal, diary }: { goal: Goal; diary: Diary }) {
  const all = rows<'habits'>(diary.t.habits).filter((h) => !isArchived(h, diary.today));
  const linked = all.filter((h) => goal.habitIds.includes(h.id));
  const rest = all.filter((h) => !goal.habitIds.includes(h.id));
  const toggle = (id: string, on: boolean) => patch('goals', goal.id, { habitIds: on ? [...goal.habitIds, id] : goal.habitIds.filter((x) => x !== id) });
  return (
    <Panel
      title="Habits that carry it"
      i={5}
      actions={
        <Menu
          label={rest.length ? 'Link a habit' : undefined}
          trigger={
            <Button size="sm" variant="ghost" icon={Plus}>
              Link
            </Button>
          }
          items={[...rest.map((h) => ({ label: h.name, onSelect: () => void toggle(h.id, true) })), { label: 'New habit', icon: Plus, divider: rest.length > 0, onSelect: () => createNew('habit') }]}
        />
      }
    >
      {linked.length ? (
        <ul className="-my-1 space-y-0.5">
          {linked.map((h) => {
            const days = diary.habitDays(h.id);
            const { rate } = habitRate(h, days, goal.startDate, goal.targetDate, diary.today, diary.settings.habitsCountSkips);
            const streak = streakOf(h, days, diary.today, diary.settings.weekStart);
            return (
              <li key={h.id} className="flex items-center gap-3 py-1.5" style={tinted(h.color)}>
                <span className="tint tint-ink grid size-9 shrink-0 place-items-center rounded-[11px]">
                  <HabitIcon name={h.icon} size={17} />
                </span>
                <span className="min-w-0 flex-1 leading-tight">
                  <span className="block truncate">{h.name}</span>
                  <span className="t-note">
                    {rate === null ? 'Not started yet' : `${Math.round(rate * 100)}% kept`}
                    {streak.current > 1 && `, ${streak.current} ${streak.unit}s in a row`}
                  </span>
                </span>
                <button type="button" onClick={() => toggle(h.id, false)} className="t-note rounded-md px-2 py-1 hover:text-ink">
                  Unlink
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="t-label flex gap-2.5">
          <Flag size={15} className="mt-0.5 shrink-0" aria-hidden /> Link the habits that make this goal likely. They show how steady the effort is; progress still comes from milestones.
        </p>
      )}
    </Panel>
  );
}
