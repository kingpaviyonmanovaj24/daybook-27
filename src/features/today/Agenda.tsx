import { ArrowRight, CornerDownLeft, Ellipsis, ListPlus, MapPin, Pencil, Trash2 } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { GUTTER, TaskRow } from './TaskRow';
import { createNew, edit } from '../capture/capture';
import { readQuickText } from '../../logic/quickText';
import { blankTask, deleteTasks, finishStudy, moveTasks } from '../../logic/actions';
import { studyName } from '../../logic/placement';
import type { Day, Diary, TaskOn } from '../../logic/diary';
import { put, useSettings } from '../../data/store';
import { CATEGORY, EVENT_KIND, PRIORITY, SUBJECT } from '../../data/constants';
import { useClock } from '../../lib/clock';
import { addDays, clockTime, duration, fromMinutes, mediumDate, toMinutes, type DateKey } from '../../lib/dates';
import type { CalendarEvent, StudySession } from '../../data/types';
import { Button, IconButton } from '../../ui/button';
import { Empty, Fold, Panel, Tag } from '../../ui/display';
import { Dot, Tick } from '../../ui/forms';
import { ask, Menu } from '../../ui/overlay';
import { toast, toastUndo } from '../../ui/toast';
import { cn } from '../../ui/cn';

type Slot = { at: string; end: string | null; key: string } & ({ kind: 'task'; task: TaskOn } | { kind: 'event'; event: CalendarEvent } | { kind: 'study'; study: StudySession });

/** The day laid out along a line, the way a planner page is. */
export function Agenda({ day, isToday, diary }: { day: Day; isToday: boolean; diary: Diary }) {
  const time = useClock((c) => c.time);
  const overdue = isToday ? diary.overdue() : [];
  const { timed, anytime, finished, skipped, allDay } = useMemo(() => {
    const slots: Slot[] = [
      ...day.tasks.filter((t) => t.task.start).map((t): Slot => ({ kind: 'task', at: t.task.start!, end: t.task.end, key: t.key, task: t })),
      ...day.events.filter((e) => e.start).map((e): Slot => ({ kind: 'event', at: e.start!, end: e.end, key: e.id, event: e })),
      ...day.study.filter((s) => s.start).map((s): Slot => ({ kind: 'study', at: s.start!, end: fromMinutes(Math.min(1439, toMinutes(s.start!) + s.planned)), key: s.id, study: s })),
    ].sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
    const loose = day.tasks.filter((t) => !t.task.start);
    return {
      timed: slots,
      anytime: loose.filter((t) => !t.done && !t.skipped).sort((a, b) => PRIORITY[b.task.priority].rank - PRIORITY[a.task.priority].rank || a.task.order - b.task.order),
      finished: loose.filter((t) => t.done),
      skipped: loose.filter((t) => t.skipped),
      allDay: day.events.filter((e) => !e.start),
    };
  }, [day]);
  const looseStudy = day.study.filter((s) => !s.start);
  const nothing = !day.tasks.length && !day.events.length && !day.study.length;

  return (
    <Panel
      id="agenda"
      title={isToday ? 'Today\u2019s agenda' : 'The plan'}
      i={3}
      className="scroll-mt-20"
      actions={
        <Button size="sm" icon={ListPlus} onClick={() => createNew('task', { date: day.date })}>
          New task
        </Button>
      }
    >
      <QuickLine day={day} />
      {allDay.length > 0 && (
        <ul className="mt-4 flex flex-wrap gap-2">
          {allDay.map((e) => (
            <li key={e.id}>
              <button type="button" onClick={() => edit('event', e)} className="flex items-center gap-2 rounded-full bg-well px-3.5 py-1.5 text-[0.86rem] transition hover:bg-well-2">
                <Dot tint={e.kind === 'deadline' ? 'clay' : e.kind === 'birthday' ? 'rose' : CATEGORY[e.category].tint} />
                {e.title}
                <span className="text-ink-3">{EVENT_KIND[e.kind].label}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {overdue.length > 0 && <CarriedOver items={overdue} today={day.date} />}

      {timed.length > 0 && (
        <div className="relative mt-5">
          {/* the line of the day */}
          <span aria-hidden className="absolute top-2 bottom-2 left-[10px] w-px bg-line sm:left-[calc(4.6rem+0.75rem+10px)]" />
          <ul>
            <AnimatePresence initial={false}>
              {timed.map((s, i) => {
                const prev = timed[i - 1];
                const nowHere = isToday && time < s.at && (!prev || prev.at <= time);
                const gap = prev ? toMinutes(s.at) - Math.max(toMinutes(prev.end ?? prev.at), 0) : 0;
                return [
                  nowHere && <Now key="now" time={time} />,
                  gap >= 90 && !nowHere && <Gap key={`gap-${s.key}`} minutes={gap} />,
                  s.kind === 'task' ? <TaskRow key={s.key} item={s.task} gutter /> : s.kind === 'event' ? <EventRow key={s.key} event={s.event} /> : <StudyRow key={s.key} study={s.study} gutter />,
                ];
              })}
              {isToday && timed.at(-1)!.at <= time && <Now key="now" time={time} />}
            </AnimatePresence>
          </ul>
        </div>
      )}

      {(anytime.length > 0 || looseStudy.length > 0) && (
        <Group title={timed.length ? 'Any time' : 'To do'}>
          <Rows items={anytime} />
          {looseStudy.length > 0 && (
            <ul>
              {looseStudy.map((s) => (
                <StudyRow key={s.id} study={s} />
              ))}
            </ul>
          )}
        </Group>
      )}

      {finished.length > 0 && (
        <div className="mt-4 border-t pt-3">
          <Fold summary={`${finished.length} finished`} open={!anytime.length || finished.length <= 3}>
            <Rows items={finished} />
          </Fold>
        </div>
      )}

      {(skipped.length > 0 || day.moved.length > 0) && (
        <div className="mt-4 border-t pt-3">
          <Fold summary={[skipped.length > 0 && `${skipped.length} skipped`, day.moved.length > 0 && `${day.moved.length} moved to another day`].filter(Boolean).join(', ')} open={!isToday}>
            <Rows items={skipped} />
            <MovedOn list={day.moved} />
          </Fold>
        </div>
      )}

      {nothing && !overdue.length && !day.moved.length && (
        <Empty title={isToday ? 'An open day' : 'Nothing planned yet'}>
          {isToday ? 'Write the first thing you want to do. Try \u201c7pm Revise graphs #placement\u201d.' : 'Add something above and it will be here when the day comes.'}
        </Empty>
      )}
    </Panel>
  );
}

/** What this day once held. The tasks live on under their new dates. */
export function MovedOn({ list }: { list: Day['moved'] }) {
  if (!list.length) return null;
  return (
    <ul>
      {list.map(({ task }) => (
        <li key={task.id} className="flex items-baseline gap-3 py-1.5 text-[0.93rem] text-ink-2">
          <ArrowRight size={14} className="shrink-0 translate-y-0.5 text-ink-3" aria-hidden />
          <span className="min-w-0 flex-1">{task.title}</span>
          <Link to={`/today/${task.date}`} className="t-note shrink-0 rounded-sm underline decoration-line underline-offset-4 hover:decoration-accent">
            {task.done ? 'done' : 'now'} {mediumDate(task.date)}
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** Only the latest few, however many there are. A long backlog should be easy to put down, not something to wade through. */
function CarriedOver({ items, today }: { items: TaskOn[]; today: DateKey }) {
  const [shown, setShown] = useState(5);
  const week = addDays(today, -7);
  const old = items.filter((x) => x.date < week);
  const tasks = (n: number) => `${n} ${n === 1 ? 'task' : 'tasks'}`;
  const letGo = async (list: TaskOn[]) => {
    if (await ask({ title: `Delete ${tasks(list.length)}?`, body: 'They were planned for earlier days and never finished. Everything you did finish stays.', confirm: 'Delete', danger: true })) toastUndo(`${tasks(list.length)} deleted`, deleteTasks(list));
  };
  return (
    <Group
      title="Carried over"
      note={items.length === 1 ? 'One task from an earlier day' : `${items.length} tasks from earlier days`}
      actions={
        items.length > 1 && (
          <Menu
            label="Carried over tasks"
            trigger={<IconButton size="sm" icon={Ellipsis} label="Sort these out" />}
            items={[
              items.length <= 20 && { label: 'Move all to today', icon: ArrowRight, onSelect: () => toastUndo(`${tasks(items.length)} moved to today`, moveTasks(items, today)) },
              old.length > 0 && old.length < items.length && { label: `Delete the ${old.length} older than a week`, icon: Trash2, danger: true, onSelect: () => void letGo(old) },
              { label: `Delete all ${items.length}`, icon: Trash2, danger: true, onSelect: () => void letGo(items) },
            ]}
          />
        )
      }
    >
      <Rows items={items.slice(0, shown)} showDate />
      {items.length > shown && (
        <Button size="sm" variant="ghost" onClick={() => setShown(shown + 20)}>
          Show {Math.min(20, items.length - shown)} more
        </Button>
      )}
    </Group>
  );
}

const Group = ({ title, note, actions, children }: { title: string; note?: string; actions?: React.ReactNode; children: React.ReactNode }) => (
  <div className="mt-6">
    <div className="flex items-center gap-3">
      <h3 className="flex flex-1 items-baseline gap-2.5 text-[0.88rem] font-medium text-ink-2">
        {title}
        {note && <span className="t-note font-normal">{note}</span>}
      </h3>
      {actions}
    </div>
    <div className="mt-1">{children}</div>
  </div>
);
export const Rows = ({ items, showDate }: { items: TaskOn[]; showDate?: boolean }) => (
  <ul>
    <AnimatePresence initial={false}>
      {items.map((t) => (
        <TaskRow key={t.key} item={t} showDate={showDate} />
      ))}
    </AnimatePresence>
  </ul>
);

function Now({ time }: { time: string }) {
  const { timeFormat } = useSettings();
  return (
    <motion.li layout="position" className="relative flex items-center gap-3 py-1" aria-label={`Now, ${clockTime(time, timeFormat)}`}>
      <span className="t-figure w-[4.6rem] shrink-0 text-right text-[0.78rem] whitespace-nowrap text-accent max-sm:hidden">{clockTime(time, timeFormat)}</span>
      <span className="z-[1] ml-[6px] size-[9px] shrink-0 rounded-full bg-accent ring-4 ring-accent/20" />
      <span className="t-figure text-[0.75rem] text-accent sm:hidden">{clockTime(time, timeFormat)}</span>
      <span className="h-px flex-1 bg-accent/45" />
    </motion.li>
  );
}
const Gap = ({ minutes }: { minutes: number }) => (
  <li aria-hidden className="py-1 pl-[34px] text-[0.78rem] sm:pl-[calc(4.6rem+0.75rem+34px)] text-ink-3 italic">
    {duration(Math.floor(minutes / 15) * 15)} free
  </li>
);

function EventRow({ event }: { event: CalendarEvent }) {
  const { timeFormat } = useSettings();
  return (
    <motion.li layout="position" className="group flex items-start gap-3 py-2.5">
      <span className={GUTTER}>{clockTime(event.start!, timeFormat)}</span>
      <span className="z-[1] mt-[5px] ml-[4px] size-[13px] shrink-0 rounded-[4px]" style={{ background: `var(--${CATEGORY[event.category].tint})` }} aria-hidden />
      <button type="button" onClick={() => edit('event', event)} className="ml-1 min-w-0 flex-1 rounded-md text-left">
        <span className="block">{event.title}</span>
        <span className="mt-0.5 flex flex-wrap gap-x-3 text-[0.79rem] text-ink-3">
          <span className="font-mono text-[0.75rem] sm:hidden">
            {clockTime(event.start!, timeFormat)}
            {event.end && ` \u2013 ${clockTime(event.end, timeFormat)}`}
          </span>
          {event.end && <span className="font-mono text-[0.75rem] max-sm:hidden">until {clockTime(event.end, timeFormat)}</span>}
          <span>{EVENT_KIND[event.kind].label}</span>
          {event.location && (
            <span className="inline-flex items-center gap-1">
              <MapPin size={12} aria-hidden /> {event.location}
            </span>
          )}
        </span>
      </button>
      <Pencil size={14} className="mt-1.5 shrink-0 text-ink-3 opacity-0 transition group-hover:opacity-100" aria-hidden />
    </motion.li>
  );
}

/** Study sessions planned in the placement centre belong to the day too. */
export function StudyRow({ study, gutter }: { study: StudySession; gutter?: boolean }) {
  const { timeFormat } = useSettings();
  const subject = SUBJECT[study.subject];
  const name = studyName(study);
  return (
    <motion.li layout="position" className={cn('flex items-start gap-3', 'py-2.5')}>
      {gutter && <span className={GUTTER}>{clockTime(study.start!, timeFormat)}</span>}
      <span className="relative z-[1] mt-px">
        <Tick checked={study.done} label={`${study.done ? 'Reopen' : 'Complete'} ${name}`} size={21} onChange={(done) => finishStudy(study, done)} />
      </span>
      <div className="min-w-0 flex-1">
        <p className={cn(study.done && 'text-ink-3 line-through decoration-[1.5px]')}>{name}</p>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-3 text-[0.79rem] text-ink-3">
          {study.start && <span className="font-mono text-[0.75rem] sm:hidden">{clockTime(study.start, timeFormat)}</span>}
          {name !== subject.label && <Tag tint={subject.tint}>{subject.label}</Tag>}
          <span>
            {study.actual && study.actual !== study.planned ? `${duration(study.actual)} of ` : ''}
            {duration(study.planned)} of study
          </span>
        </p>
      </div>
    </motion.li>
  );
}

/** Type a task the way you would say it. */
function QuickLine({ day }: { day: Day }) {
  const [text, setText] = useState('');
  const { timeFormat } = useSettings();
  const read = text.trim() ? readQuickText(text) : null;
  const add = () => {
    if (!read?.title) return;
    put('tasks', { ...blankTask(day.date), title: read.title, start: read.start, end: read.end, ...(read.category && { category: read.category }), ...(read.priority && { priority: read.priority }) });
    setText('');
    if (read.start) toast(`Added at ${clockTime(read.start, timeFormat)}`, { kind: 'done' });
  };
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        add();
      }}
    >
      <div className="flex items-center gap-3 border-b pb-2.5 transition-colors focus-within:border-accent">
        <span aria-hidden className="ml-px size-[19px] shrink-0 rounded-full border-[1.5px] border-dashed border-ink-3/70" />
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Write a task and press Enter" aria-label="New task" maxLength={300} className="min-w-0 flex-1 bg-transparent py-1 focus:outline-none" />
        {read?.title && (
          <button type="submit" className="inline-flex items-center gap-1.5 rounded-lg bg-well px-2.5 py-1 text-[0.8rem] text-ink-2 transition hover:bg-well-2 hover:text-ink">
            Add <CornerDownLeft size={13} aria-hidden />
          </button>
        )}
      </div>
      {read && (read.start || read.category || read.priority) && (
        <p className="mt-2 flex flex-wrap items-center gap-1.5 text-[0.8rem] text-ink-2" aria-live="polite">
          {read.start && (
            <Tag tint="blue">
              {clockTime(read.start, timeFormat)}
              {read.end && ` \u2013 ${clockTime(read.end, timeFormat)}`}
            </Tag>
          )}
          {read.category && <Tag tint={CATEGORY[read.category].tint}>{CATEGORY[read.category].label}</Tag>}
          {read.priority && <Tag tint="clay">{PRIORITY[read.priority].label} priority</Tag>}
        </p>
      )}
    </form>
  );
}
