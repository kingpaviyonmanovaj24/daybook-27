import { CalendarDays, Moon, Sunrise } from 'lucide-react';
import { useState } from 'react';
import { create } from 'zustand';
import { moveTask } from '../../logic/actions';
import type { TaskOn } from '../../logic/diary';
import { useSettings } from '../../data/store';
import { clock, useClock } from '../../lib/clock';
import { addDays, clockTime, FIRST_DAY, fromMinutes, inWords, LAST_DAY, mediumDate, toMinutes, type DateKey } from '../../lib/dates';
import { Button } from '../../ui/button';
import { MonthPicker } from '../../ui/dates';
import { Field, TimeInput } from '../../ui/forms';
import { Dialog } from '../../ui/overlay';
import { toastUndo } from '../../ui/toast';

const useReschedule = create<{ item: TaskOn | null }>()(() => ({ item: null }));
export const openReschedule = (item: TaskOn) => useReschedule.setState({ item });
const close = () => useReschedule.setState({ item: null });

/** Another day, another time. The task keeps its original date in its history. */
export function Reschedule() {
  const item = useReschedule((s) => s.item);
  return (
    <Dialog open={!!item} onOpenChange={(o) => !o && close()} title="When suits you better?" description={item?.task.title} size="sm">
      {item && <Choose key={item.key} item={item} />}
    </Dialog>
  );
}

function Choose({ item }: { item: TaskOn }) {
  const { task, date } = item;
  const { timeFormat } = useSettings();
  const today = useClock((c) => c.today);
  const now = useClock((c) => (c.season === 'during' ? c.time : '00:00'));
  const [day, setDay] = useState<DateKey>(date > today ? date : today);
  const [start, setStart] = useState(task.start);
  const go = (to: DateKey, at: string | null) => {
    if (to === date && at === task.start) return close();
    const length = task.start && task.end ? toMinutes(task.end) - toMinutes(task.start) : 0;
    const undo = moveTask(item, to, { start: at, end: at && length > 0 ? fromMinutes(Math.min(1439, toMinutes(at) + length)) : null });
    toastUndo(`Moved to ${inWords(to, clock().today)}${at ? `, ${clockTime(at, timeFormat)}` : ''}`, undo);
    close();
  };
  // an hour from now, on the next half hour
  const later = Math.ceil((toMinutes(now) + 60) / 30) * 30;
  const quick = 'flex w-full items-center gap-3 rounded-well bg-well px-4 py-3 text-left transition hover:bg-well-2';
  return (
    <div>
      <div className="grid gap-2">
        {later <= 23 * 60 && (
          <button type="button" className={quick} onClick={() => go(today, fromMinutes(later))}>
            <Moon size={17} strokeWidth={1.7} className="text-accent" aria-hidden />
            <span className="flex-1">Later today</span>
            <span className="t-figure text-[0.88rem] text-ink-2">{clockTime(fromMinutes(later), timeFormat)}</span>
          </button>
        )}
        {today < LAST_DAY && (
          <button type="button" className={quick} onClick={() => go(addDays(today, 1), task.start)}>
            <Sunrise size={17} strokeWidth={1.7} className="text-accent" aria-hidden />
            <span className="flex-1">Tomorrow{task.start ? ', same time' : ''}</span>
            <span className="t-figure text-[0.88rem] text-ink-2">{task.start ? clockTime(task.start, timeFormat) : mediumDate(addDays(today, 1))}</span>
          </button>
        )}
      </div>
      <p className="t-label mt-5 mb-2 flex items-center gap-2">
        <CalendarDays size={15} aria-hidden /> Or choose a day
      </p>
      <div className="flex justify-center">
        <MonthPicker value={day} onPick={(d) => setDay(d < FIRST_DAY ? FIRST_DAY : d)} />
      </div>
      <div className="mt-4 flex items-end gap-3">
        <Field label="At" optional className="flex-1">
          <TimeInput value={start} onChange={setStart} />
        </Field>
        <Button variant="primary" onClick={() => go(day, start)}>
          Move to {inWords(day, today)}
        </Button>
      </div>
      {task.moves.length > 0 && <p className="t-note mt-4 border-t pt-3">First planned for {mediumDate(task.moves[0]!.date)}.</p>}
    </div>
  );
}
