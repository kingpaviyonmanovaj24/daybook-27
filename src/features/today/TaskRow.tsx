import { ArrowRight, BellRing, CalendarClock, CopyPlus, Ellipsis, Flag, Pencil, Repeat, SkipForward, Target, Text, Timer, Trash2, Undo2 } from 'lucide-react';
import { motion } from 'motion/react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { edit } from '../capture/capture';
import { setLink } from '../focus/timer';
import { openReschedule } from './Reschedule';
import { deleteTask, moveTask, setTaskDone, setTaskSkipped } from '../../logic/actions';
import { TASK_STATUS, taskStatus } from '../../logic/tasks';
import type { TaskOn } from '../../logic/diary';
import { describeRecurrence } from '../../lib/recurrence';
import { addDays, clockTime, inWords, LAST_DAY, mediumDate, relativeDay, type DateKey } from '../../lib/dates';
import { put, useRow, useSettings } from '../../data/store';
import { local, useClock, useToday } from '../../lib/clock';
import { CATEGORY, PRIORITY } from '../../data/constants';
import { cn } from '../../ui/cn';
import { IconButton } from '../../ui/button';
import { Dot, Tick } from '../../ui/forms';
import { ask, Menu, Tip } from '../../ui/overlay';
import { Tag } from '../../ui/display';
import { toastUndo } from '../../ui/toast';

export async function removeTask(item: TaskOn) {
  if (!item.repeats) {
    if (await ask({ title: 'Delete this task?', body: item.task.title, confirm: 'Delete', danger: true })) toastUndo('Task deleted', deleteTask(item));
    return;
  }
  const scope = await ask({
    title: 'Delete which days?',
    body: `\u201c${item.task.title}\u201d repeats.`,
    confirm: '',
    options: [
      { value: 'day', label: `Only ${mediumDate(item.date)}` },
      ...(item.date > item.task.date ? [{ value: 'after', label: 'This day and every one after' }] : []),
      { value: 'all', label: 'All of them, past and future' },
    ],
  });
  if (scope) toastUndo('Task deleted', deleteTask(item, scope as 'day'));
}

/** The column of hours on the left of a planner page. Phones have no room for it, so times move into the line below. */
export const GUTTER = 't-figure w-[4.6rem] shrink-0 pt-[3px] text-right text-[0.78rem] whitespace-nowrap text-ink-3 max-sm:hidden';

/** One task: tick it, open it, or do something else with it. `gutter` shows the time on the left, as a planner does. */
export function TaskRow({ item, gutter, showDate, compact }: { item: TaskOn; gutter?: boolean; showDate?: boolean; compact?: boolean }) {
  const { task, date, done } = item;
  const today = useToday();
  const go = useNavigate();
  const { timeFormat } = useSettings();
  const goal = useRow('goals', task.goalId);
  const [open, setOpen] = useState(false);
  const status = useClock((c) => taskStatus(item, c.stamp));
  const first = task.moves[0]?.date;
  const extra = task.description || task.notes;
  const time = task.start ? `${clockTime(task.start, timeFormat)}${task.end ? ` \u2013 ${clockTime(task.end, timeFormat)}` : ''}` : null;
  const move = (to: DateKey) => toastUndo(`Moved to ${inWords(to, today)}`, moveTask(item, to));
  const cat = CATEGORY[task.category];

  return (
    <motion.li layout="position" exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }} className="group relative">
      <div data-done={done || undefined} className={cn('task-row flex items-start gap-3', compact ? 'py-1.5' : 'py-2.5')}>
        {gutter && <span className={GUTTER}>{task.start ? clockTime(task.start, timeFormat) : ''}</span>}
        <span className="relative z-[1] mt-px">
          <Tick checked={done} onChange={(v) => setTaskDone(item, v)} label={`${done ? 'Reopen' : 'Complete'} ${task.title}`} size={21} />
        </span>
        <div className="min-w-0 flex-1">
          <button type="button" onClick={() => (extra ? setOpen((o) => !o) : edit('task', task))} aria-expanded={extra ? open : undefined} className="block w-full rounded-md text-left">
            <span className={cn('relative transition-colors duration-300', (done || item.skipped) && 'text-ink-3', item.skipped && 'italic')}>
              {/* the line is drawn through the words when a task is finished */}
              <span className="bg-[linear-gradient(currentColor,currentColor)] bg-[length:0_1.5px] bg-[position:0_58%] bg-no-repeat transition-[background-size] duration-500 ease-out-soft" style={{ backgroundSize: done ? '100% 1.5px' : undefined }}>
                {task.title}
              </span>
            </span>
          </button>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[0.79rem] text-ink-3">
            {(status === 'overdue' || status === 'skipped') && <Tag tint={status === 'overdue' ? 'amber' : 'stone'}>{TASK_STATUS[status]}</Tag>}
            {showDate && <span className="text-ink-2">{relativeDay(date, today)}</span>}
            {time && <span className={cn('font-mono text-[0.75rem]', gutter && 'sm:hidden')}>{time}</span>}
            {gutter && task.end && <span className="font-mono text-[0.75rem] max-sm:hidden">until {clockTime(task.end, timeFormat)}</span>}
            <span className="inline-flex items-center gap-1.5">
              <Dot tint={cat.tint} className="!size-1.5" />
              {cat.label}
            </span>
            {PRIORITY[task.priority].rank >= 2 && (
              <span className={cn('inline-flex items-center gap-1', task.priority === 'urgent' ? 'text-danger' : 'text-ink-2')}>
                <Flag size={12} strokeWidth={2} aria-hidden /> {PRIORITY[task.priority].label}
              </span>
            )}
            {goal && (
              <Link to={`/goals/${goal.id}`} className="inline-flex max-w-52 items-center gap-1 truncate hover:text-ink hover:underline">
                <Target size={12} strokeWidth={2} className="shrink-0" aria-hidden /> <span className="truncate">{goal.title}</span>
              </Link>
            )}
            {task.repeat && (
              <Tip label={describeRecurrence(task.repeat, task.date)}>
                <span tabIndex={-1}>
                  <Repeat size={12} strokeWidth={2} aria-label={describeRecurrence(task.repeat, task.date)} />
                </span>
              </Tip>
            )}
            {task.remind !== null && !done && <BellRing size={12} strokeWidth={2} aria-label="Has a reminder" />}
            {first && first !== date && <span>first planned for {mediumDate(first)}</span>}
            {extra && <Text size={12} strokeWidth={2} aria-label="Has notes" />}
            {done && item.completedAt && <span>done at {clockTime(local(item.completedAt).time, timeFormat)}</span>}
          </div>
          {open && extra && (
            <div className="mt-2 space-y-2 rounded-well bg-well px-3.5 py-3 text-[0.9rem] leading-relaxed whitespace-pre-wrap">
              {task.description && <p>{task.description}</p>}
              {task.notes && <p className="text-ink-2">{linkify(task.notes)}</p>}
            </div>
          )}
        </div>
        <div className="flex shrink-0 items-center opacity-100 transition-opacity lg:opacity-0 lg:group-focus-within:opacity-100 lg:group-hover:opacity-100 has-[[data-state=open]]:opacity-100">
          {!done && !item.skipped && date < LAST_DAY && !compact && <IconButton icon={ArrowRight} label={date < today ? 'Move to today' : 'Move to tomorrow'} onClick={() => move(date < today ? today : addDays(date, 1))} className="max-lg:hidden" />}
          <Menu
            trigger={
              <button type="button" aria-label={`More for ${task.title}`} className="grid size-8 place-items-center rounded-control text-ink-2 transition hover:bg-well hover:text-ink data-[state=open]:bg-well">
                <Ellipsis size={17} strokeWidth={1.8} />
              </button>
            }
            items={[
              { label: 'Edit', icon: Pencil, onSelect: () => edit('task', task) },
              !done && {
                label: 'Focus on this', icon: Timer,
                onSelect: () => {
                  setLink({ type: 'task', id: task.id, label: task.title });
                  go('/focus/timer');
                },
              },
              date !== today && { label: 'Move to today', icon: ArrowRight, onSelect: () => move(today) },
              date === today && date < LAST_DAY && { label: 'Move to tomorrow', icon: ArrowRight, onSelect: () => move(addDays(date, 1)) },
              !done && { label: 'Reschedule', icon: CalendarClock, onSelect: () => openReschedule(item) },
              !done && !item.skipped && { label: item.repeats ? 'Skip this day' : 'Skip', icon: SkipForward, onSelect: () => toastUndo('Skipped, and that is fine', setTaskSkipped(item, true)) },
              item.skipped && { label: 'Bring it back', icon: Undo2, onSelect: () => void setTaskSkipped(item, false) },
              { label: 'Duplicate', icon: CopyPlus, onSelect: () => void put('tasks', { ...task, id: undefined, date, repeat: null, done: false, completedAt: null, skippedAt: null, moves: [], order: Date.now() }) },
              { label: 'Delete', icon: Trash2, danger: true, divider: true, onSelect: () => void removeTask(item) },
            ]}
          />
        </div>
      </div>
    </motion.li>
  );
}

/** Turns web addresses in notes into links, and nothing else. */
export function linkify(text: string) {
  return text.split(/(https?:\/\/[^\s<>"')\]]+)/g).map((part, i) =>
    i % 2 ? (
      <a key={i} href={part} target="_blank" rel="noreferrer noopener" className="break-all text-accent underline underline-offset-2">
        {part}
      </a>
    ) : (
      part
    ),
  );
}
