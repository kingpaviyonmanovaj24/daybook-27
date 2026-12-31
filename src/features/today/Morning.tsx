import { ArrowRight, BookOpen, ListChecks, X } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { bringAlong, leaveBehind, leftovers, markSeen, tellDay, unreadReport } from '../../logic/report';
import type { Diary } from '../../logic/diary';
import { useSettings } from '../../data/store';
import { useClock } from '../../lib/clock';
import { addDays, clockTime, weekdayName } from '../../lib/dates';
import { Button, IconButton } from '../../ui/button';
import { step } from '../../ui/cn';
import { Tick } from '../../ui/forms';
import { toastUndo } from '../../ui/toast';

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** What yesterday came to, once, the next time the diary is opened. Nothing moves unless it is asked to. */
export function Morning({ diary }: { diary: Diary }) {
  const report = unreadReport(diary);
  const phase = useClock((c) => c.phase);
  const { timeFormat } = useSettings();
  const go = useNavigate();
  const [choosing, setChoosing] = useState(false);
  const [left, setLeft] = useState<ReadonlySet<string>>(new Set());
  if (!report) return null;
  const { date } = report;
  const told = tellDay(diary, date);
  const open = leftovers(diary, date);
  const chosen = open.filter((x) => !left.has(x.key));
  const when = date === addDays(diary.today, -1) ? 'yesterday' : weekdayName(date);
  const morning = phase === 'dawn' || phase === 'morning';
  const facts = [
    told.by.completed.length > 0 && `${count(told.by.completed.length, 'task')} completed`,
    told.by.overdue.length > 0 && `${count(told.by.overdue.length, 'task')} left unfinished`,
    told.by.skipped.length > 0 && `${count(told.by.skipped.length, 'task')} skipped`,
    told.habits.length > 0 && `${count(told.habits.length, 'habit')} kept`,
    told.day.focusMinutes >= 1 && `${Math.round(told.day.focusMinutes)} minutes of focus`,
  ].filter(Boolean) as string[];
  const move = (list: typeof open) => toastUndo(`${count(list.length, 'task')} moved to today`, bringAlong(list, date, diary.today));
  return (
    <section aria-label={`An update from ${when}`} className="glass rise mt-5 px-5 py-4 sm:px-6 sm:py-5" style={step(2)}>
      <div className="flex items-start gap-4">
        <div className="min-w-0 flex-1">
          <h2 className="font-serif text-[1.2rem] leading-snug font-medium">
            {morning ? 'Good morning!' : 'Welcome back!'} Here’s a little update from {when}.
          </h2>
          {facts.length > 0 ? (
            <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-[0.95rem] text-ink-2">
              {facts.map((f) => (
                <li key={f} className="flex items-center gap-2 before:size-1.5 before:rounded-full before:bg-accent before:content-['']">
                  {f}
                </li>
              ))}
            </ul>
          ) : (
            <p className="t-label mt-1.5">A quiet day, noted as it was.</p>
          )}
        </div>
        <IconButton icon={X} label="Dismiss" onClick={() => markSeen(date)} className="-mt-1 -mr-2" />
      </div>
      {open.length > 0 && <p className="mt-3.5">Would you like to move {open.length === 1 ? 'the unfinished task' : 'the unfinished tasks'} to today?</p>}
      {choosing && open.length > 0 && (
        <ul className="mt-2 border-y py-1.5">
          {open.map((x) => (
            <li key={x.key}>
              <label className="flex items-center gap-3 py-2">
                <Tick square size={20} checked={!left.has(x.key)} label={`Move ${x.task.title}`} onChange={(on) => setLeft((s) => { const n = new Set(s); if (on) n.delete(x.key); else n.add(x.key); return n; })} />
                <span className="min-w-0 flex-1">{x.task.title}</span>
                {x.task.start && <span className="t-figure text-[0.82rem] text-ink-3">{clockTime(x.task.start, timeFormat)}</span>}
              </label>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-3.5 flex flex-wrap gap-2">
        {open.length > 0 &&
          (choosing ? (
            <Button size="sm" variant="primary" icon={ArrowRight} disabled={!chosen.length} onClick={() => move(chosen)}>
              Move {chosen.length === open.length ? 'all' : chosen.length} to today
            </Button>
          ) : (
            <>
              <Button size="sm" variant="primary" icon={ArrowRight} onClick={() => move(open)}>
                {open.length === 1 ? 'Move it' : 'Move all'}
              </Button>
              {open.length > 1 && (
                <Button size="sm" icon={ListChecks} onClick={() => setChoosing(true)}>
                  Choose which
                </Button>
              )}
            </>
          ))}
        {open.length > 0 && (
          <Button size="sm" onClick={() => leaveBehind(open, date)}>
            Keep in {when === 'yesterday' ? 'yesterday’s' : `${when}’s`} history
          </Button>
        )}
        <Button size="sm" variant="ghost" icon={BookOpen} onClick={() => (markSeen(date), void go(`/review/daily?date=${date}`))}>
          Read the day’s review
        </Button>
      </div>
    </section>
  );
}
