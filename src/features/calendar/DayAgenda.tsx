import { Cake, CalendarPlus, Ellipsis, Flag, ListPlus, MapPin, Pencil, Repeat, SkipForward, Star, Trash2, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { goalDates, type Layer } from './marks';
import { createNew, edit } from '../capture/capture';
import { Rows, StudyRow } from '../today/Agenda';
import { HabitLine } from '../today/SidePanels';
import { MoodFace } from '../health/forms';
import { setEventDone } from '../../logic/actions';
import { patch, remove, useSettings } from '../../data/store';
import { CATEGORY, EVENT_KIND, EXERCISE, MOOD } from '../../data/constants';
import { clockTime, dayOfYear, daysAway, duration, fullDate, type DateKey } from '../../lib/dates';
import { describeRecurrence } from '../../lib/recurrence';
import type { Diary } from '../../logic/diary';
import type { CalendarEvent } from '../../data/types';
import { Button } from '../../ui/button';
import { cn } from '../../ui/cn';
import { Empty, Panel } from '../../ui/display';
import { Dot, Tick } from '../../ui/forms';
import { ask, Menu } from '../../ui/overlay';
import { toastUndo } from '../../ui/toast';

export const EVENT_ICON: Partial<Record<CalendarEvent['kind'], LucideIcon>> = { birthday: Cake, important: Star, deadline: Flag };

/** Everything on one date, in full. The calendar itself only hints at it. */
export function DayAgenda({ diary, date, shown, i = 2, plain }: { diary: Diary; date: DateKey; shown: ReadonlySet<Layer>; i?: number; plain?: boolean }) {
  const day = diary.day(date);
  const s = useSettings();
  const has = (l: Layer) => shown.has(l);
  const tasks = day.tasks.filter((t) => (t.task.category === 'placement' ? has('placement') : t.task.category === 'health' || t.task.category === 'exercise' ? has('health') : has('tasks')));
  const events = has('events') ? day.events : [];
  const study = has('placement') ? day.study : [];
  const habits = has('habits') ? day.habits : [];
  const goals = has('goals') ? (goalDates(diary.t).get(date) ?? []) : [];
  const health = has('health') && (day.water || day.sleep || day.moves.length || day.mood);
  const nothing = !tasks.length && !events.length && !study.length && !goals.length && !health && !habits.length;
  const past = date < diary.today;
  return (
    <Panel
      i={i}
      title={
        <Link to={`/today/${date}`} className="rounded-md hover:underline hover:decoration-accent hover:decoration-1 hover:underline-offset-4">
          {fullDate(date)}
        </Link>
      }
      note={`Day ${dayOfYear(date)}, ${daysAway(date, diary.today)}`}
      actions={
        <Link to={`/today/${date}`} className="inline-flex h-8 items-center rounded-control bg-well px-3 text-[0.82rem] transition hover:bg-well-2">
          Open planner
        </Link>
      }
    >
      {events.length > 0 && (
        <Block title="Events">
          <ul>
            {events.map((e) => (
              <EventLine key={e.id} event={e} date={date} />
            ))}
          </ul>
        </Block>
      )}
      {(tasks.length > 0 || study.length > 0) && (
        <Block title={tasks.length ? `Tasks, ${tasks.filter((t) => t.done).length} of ${tasks.length} done` : 'Study'}>
          <Rows items={tasks} />
          {study.length > 0 && (
            <ul>
              {study.map((x) => (
                <StudyRow key={x.id} study={x} />
              ))}
            </ul>
          )}
        </Block>
      )}
      {goals.length > 0 && (
        <Block title="Goals">
          <ul className="space-y-1.5 py-1">
            {goals.map((g) => (
              <li key={g.id + g.kind}>
                <Link to={`/goals/${g.goalId}`} className="flex items-baseline gap-2.5 rounded-lg transition hover:text-accent">
                  <Dot tint="clay" className="translate-y-[-1px]" />
                  <span className="min-w-0 flex-1">{g.title}</span>
                  <span className="t-note shrink-0">{g.kind}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Block>
      )}
      {habits.length > 0 && !plain && (
        <Block title={`Habits, ${day.habitsDone} of ${day.habitsDue}`}>
          <ul>
            {habits.map((h) => (
              <HabitLine key={h.habit.id} on={h} date={date} diary={diary} disabled={date > diary.today} />
            ))}
          </ul>
        </Block>
      )}
      {health && (
        <Block title="Health">
          <dl className="grid grid-cols-2 gap-x-5 gap-y-3 py-1 text-[0.92rem]">
            {day.water > 0 && <Line label="Water">{day.water.toLocaleString('en-US')} ml</Line>}
            {day.sleep && <Line label="Sleep">{duration(day.sleep.minutes)}</Line>}
            {day.moves.map((m) => (
              <Line key={m.id} label={EXERCISE[m.type].label}>
                {duration(m.minutes)}
              </Line>
            ))}
            {day.mood && (
              <Line label="Mood" plain>
                <span className="flex items-center gap-1.5">
                  <MoodFace mood={day.mood.mood} size={19} /> {MOOD[day.mood.mood].label}
                </span>
              </Line>
            )}
          </dl>
        </Block>
      )}
      {nothing && (
        <Empty small title={past ? 'Nothing written here' : 'Nothing planned yet'}>
          {past ? 'An empty page is only an empty page.' : 'Add the first thing below.'}
        </Empty>
      )}
      <div className="mt-5 flex flex-wrap gap-2 border-t pt-4">
        <Button size="sm" icon={CalendarPlus} onClick={() => createNew('event', { date })}>
          Event
        </Button>
        <Button size="sm" icon={ListPlus} onClick={() => createNew('task', { date })}>
          Task
        </Button>
        {s.waterTarget !== null && date <= diary.today && (
          <Button size="sm" variant="ghost" onClick={() => createNew('health', { date })}>
            Health log
          </Button>
        )}
      </div>
    </Panel>
  );
}

const Block = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="mt-5 first:mt-0">
    <h3 className="t-label mb-0.5 font-medium">{title}</h3>
    {children}
  </section>
);
const Line = ({ label, children, plain }: { label: string; children: ReactNode; plain?: boolean }) => (
  <div>
    <dt className="t-note">{label}</dt>
    <dd className={cn(!plain && 't-figure')}>{children}</dd>
  </div>
);

export async function removeEvent(event: CalendarEvent, date: DateKey) {
  if (event.repeat) {
    const scope = await ask({ title: 'Remove which days?', body: `\u201c${event.title}\u201d repeats.`, confirm: '', options: [{ value: 'day', label: 'Only this day' }, { value: 'all', label: 'All of them' }] });
    if (scope === 'day') {
      patch('calendar_events', event.id, { except: [...event.except, date] });
      toastUndo('Removed from this day', () => void patch('calendar_events', event.id, { except: event.except }));
    } else if (scope === 'all') toastUndo('Event deleted', remove('calendar_events', event.id));
    return;
  }
  if (await ask({ title: 'Delete this event?', body: event.title, confirm: 'Delete', danger: true })) toastUndo('Event deleted', remove('calendar_events', event.id));
}

export function EventLine({ event, date }: { event: CalendarEvent; date: DateKey }) {
  const { timeFormat } = useSettings();
  const Icon = EVENT_ICON[event.kind];
  return (
    <li className="group flex items-start gap-3 py-2">
      {event.kind === 'deadline' ? (
        <span className="mt-px">
          <Tick checked={event.done} label={`${event.done ? 'Reopen' : 'Complete'} ${event.title}`} size={21} onChange={(done) => setEventDone(event, done)} />
        </span>
      ) : (
        <span className="grid size-[21px] shrink-0 place-items-center text-ink-2">{Icon ? <Icon size={16} strokeWidth={1.7} aria-hidden /> : <Dot tint={CATEGORY[event.category].tint} className="!size-2.5 rounded-[3px]" />}</span>
      )}
      <button type="button" onClick={() => edit('event', event)} className="min-w-0 flex-1 rounded-md text-left">
        <span className={cn(event.done && 'text-ink-3 line-through')}>{event.title}</span>
        <span className="mt-0.5 flex flex-wrap items-center gap-x-3 text-[0.79rem] text-ink-3">
          {event.start && (
            <span className="font-mono text-[0.75rem]">
              {clockTime(event.start, timeFormat)}
              {event.end && ` \u2013 ${clockTime(event.end, timeFormat)}`}
            </span>
          )}
          <span>{EVENT_KIND[event.kind].label}</span>
          {event.location && (
            <span className="inline-flex items-center gap-1">
              <MapPin size={12} aria-hidden /> {event.location}
            </span>
          )}
          {event.repeat && <Repeat size={12} aria-label={describeRecurrence(event.repeat, event.date)} />}
        </span>
        {event.notes && <span className="mt-1 block text-[0.86rem] leading-relaxed whitespace-pre-wrap text-ink-2">{event.notes}</span>}
      </button>
      <Menu
        trigger={
          <button type="button" aria-label={`More for ${event.title}`} className="grid size-8 shrink-0 place-items-center rounded-control text-ink-2 transition hover:bg-well hover:text-ink data-[state=open]:bg-well lg:opacity-0 lg:group-focus-within:opacity-100 lg:group-hover:opacity-100 lg:data-[state=open]:opacity-100">
            <Ellipsis size={17} strokeWidth={1.8} />
          </button>
        }
        items={[
          { label: 'Edit', icon: Pencil, onSelect: () => edit('event', event) },
          event.repeat && {
            label: 'Skip this day', icon: SkipForward,
            onSelect: () => {
              patch('calendar_events', event.id, { except: [...event.except, date] });
              toastUndo('Skipped on this day', () => void patch('calendar_events', event.id, { except: event.except }));
            },
          },
          { label: 'Delete', icon: Trash2, danger: true, divider: true, onSelect: () => void removeEvent(event, date) },
        ]}
      />
    </li>
  );
}
