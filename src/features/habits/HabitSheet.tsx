import { Archive, ArchiveRestore, Pause, Pencil, Play, Trash2 } from 'lucide-react';
import { useMemo } from 'react';
import { edit } from '../capture/capture';
import { archiveHabit } from '../capture/OtherForms';
import { deleteHabit, pauseHabit, setHabit } from '../../logic/actions';
import { activeOn, describeFrequency, habitRate, isArchived, pausedOn, scheduledOn, streakOf } from '../../logic/habits';
import { useDiary } from '../../logic/diary';
import { addDays, clockTime, longDate, mediumDate, monthDays, monthName, MONTHS } from '../../lib/dates';
import type { Habit } from '../../data/types';
import { Button } from '../../ui/button';
import { cn, tinted, tintVar } from '../../ui/cn';
import { Bar, Fact } from '../../ui/display';
import { HabitIcon } from '../../ui/habitIcons';
import { ask, Sheet, Tip } from '../../ui/overlay';
import { toastUndo } from '../../ui/toast';

/** One habit in full: where it stands, its whole year, and how to change it. */
export function HabitSheet({ habit, onClose }: { habit: Habit | undefined; onClose: () => void }) {
  return (
    <Sheet open={!!habit} onOpenChange={(o) => !o && onClose()} title={habit?.name ?? 'Habit'} description={habit ? describeFrequency(habit) + (habit.remindAt ? ', with a reminder' : '') : undefined}>
      {habit && <Detail habit={habit} onClose={onClose} />}
    </Sheet>
  );
}

function Detail({ habit, onClose }: { habit: Habit; onClose: () => void }) {
  const diary = useDiary();
  const { today, settings: s } = diary;
  const days = diary.habitDays(habit.id);
  const streak = useMemo(() => streakOf(habit, days, today, s.weekStart), [habit, days, today, s.weekStart]);
  const recent = habitRate(habit, days, addDays(today, -29), today, today, s.habitsCountSkips);
  const ever = habitRate(habit, days, habit.startDate, today, today, s.habitsCountSkips);
  const paused = pausedOn(habit, today);
  const away = isArchived(habit, today);
  const drop = async () => {
    if (!(await ask({ title: `Delete \u201c${habit.name}\u201d?`, body: 'Its whole history goes with it. To stop without losing the record, archive it instead.', confirm: 'Delete', danger: true }))) return;
    onClose();
    toastUndo('Habit deleted', deleteHabit(habit));
  };
  const pct = (r: number | null) => (r === null ? '\u2013' : `${Math.round(r * 100)}%`);
  return (
    <div style={tinted(habit.color)}>
      <div className="flex items-center gap-4">
        <span className="tint tint-ink grid size-14 shrink-0 place-items-center rounded-2xl">
          <HabitIcon name={habit.icon} size={26} />
        </span>
        <p className="font-serif text-[1.05rem] leading-relaxed text-ink-2 italic">
          {away ? `Archived on ${mediumDate(habit.archivedOn!)}. Its history is kept.` : habit.archivedOn ? `Its last day is ${mediumDate(addDays(habit.archivedOn, -1))}. The history stays.` : paused ? 'Resting for now. Paused days never count against you.' : habit.notes || (streak.current ? 'Keep it small enough to do on a hard day.' : 'Any day is a good day to begin again.')}
        </p>
      </div>
      <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-5">
        <Fact label="Current run" value={streak.current} unit={streak.current === 1 ? streak.unit : `${streak.unit}s`} detail="Skipped and paused days do not break it" />
        <Fact label="Longest run" value={streak.best} unit={streak.best === 1 ? streak.unit : `${streak.unit}s`} />
        <Fact label="Last 30 days" value={pct(recent.rate)} detail={recent.scheduled ? `${recent.done} of ${recent.scheduled} planned` : 'Nothing planned yet'} />
        <Fact label="Since it began" value={pct(ever.rate)} detail={`${ever.done} ${ever.done === 1 ? 'day' : 'days'} in all`} />
      </dl>
      {habit.targetDays && (
        <div className="mt-6">
          <p className="mb-2 flex justify-between text-[0.9rem]">
            <span>Aim: {habit.targetDays} days</span>
            <span className="t-figure">{Math.min(ever.done, habit.targetDays)}/{habit.targetDays}</span>
          </p>
          <Bar value={ever.done / habit.targetDays} tint={habit.color} label="Days towards the aim" thick />
          {ever.done >= habit.targetDays && <p className="t-label mt-2">You got there. It is part of you now.</p>}
        </div>
      )}
      <h3 className="t-label mt-7 mb-2.5 font-medium">The year so far</h3>
      <div className="space-y-[3px]" role="grid" aria-label={`${habit.name} through 2027`}>
        {MONTHS.map((m) => (
          <div key={m} className="flex items-center gap-[3px]" role="row">
            <span className="t-note w-8 shrink-0 !text-[0.7rem]">{monthName(m, 'short')}</span>
            {monthDays(m).map((d) => {
              const status = days?.get(d)?.status;
              const future = d > today;
              const planned = activeOn(habit, d) && (habit.frequency.kind === 'weekly' || scheduledOn(habit, d));
              const label = `${longDate(d)}: ${status === 'done' ? 'done' : status === 'skipped' ? 'skipped' : future ? 'ahead' : planned ? 'not marked' : 'not planned'}`;
              return (
                <Tip key={d} label={label}>
                  <button
                    type="button"
                    role="gridcell"
                    disabled={future || away}
                    aria-label={label}
                    onClick={() => setHabit(habit.id, d, status === 'done' ? 'open' : 'done')}
                    className={cn('h-[9px] min-w-0 flex-1 rounded-[3px] transition-transform duration-100 hover:scale-150', future && 'opacity-40')}
                    style={{ background: status === 'done' ? tintVar(habit.color) : status === 'skipped' ? `color-mix(in oklab, ${tintVar(habit.color)} 38%, transparent)` : planned ? 'var(--well-2)' : 'transparent', boxShadow: planned || status ? undefined : 'inset 0 0 0 1px var(--line)' }}
                  />
                </Tip>
              );
            })}
          </div>
        ))}
      </div>
      <p className="t-note mt-2.5">Began {mediumDate(habit.startDate)}{habit.remindAt ? `, reminder at ${clockTime(habit.remindAt, s.timeFormat)}` : ''}. Choose a past day to correct it.</p>
      <div className="mt-7 flex flex-wrap gap-2 border-t pt-5">
        <Button size="sm" icon={Pencil} onClick={() => edit('habit', habit)}>
          Edit
        </Button>
        {!habit.archivedOn && (
          <Button size="sm" icon={paused ? Play : Pause} onClick={() => pauseHabit(habit)}>
            {paused ? 'Resume' : 'Pause'}
          </Button>
        )}
        <Button size="sm" icon={habit.archivedOn ? ArchiveRestore : Archive} onClick={() => archiveHabit(habit)}>
          {habit.archivedOn ? 'Bring back' : 'Archive'}
        </Button>
        <Button size="sm" variant="ghost" icon={Trash2} onClick={() => void drop()} className="ml-auto hover:!text-danger">
          Delete
        </Button>
      </div>
    </div>
  );
}
