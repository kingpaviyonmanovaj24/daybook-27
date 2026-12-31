import { ArrowRight, Flag, Leaf, X } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { MoodFace } from '../health/forms';
import { useLocked } from '../journal/lock';
import { saveDay } from '../../logic/actions';
import { useDiary } from '../../logic/diary';
import { AREAS, scoreDay, statusOf, STATUS_LABEL } from '../../logic/score';
import { MOOD } from '../../data/constants';
import { useClock } from '../../lib/clock';
import { dayOfYear, daysAway, duration, fullDate, type DateKey } from '../../lib/dates';
import { Button } from '../../ui/button';
import { Bar, Ring } from '../../ui/display';
import { Input } from '../../ui/forms';

/** What one dot is made of, and the two things only a person can say about a day: that it was rest, or that it mattered. */
export function DayDetail({ date, onClose }: { date: DateKey; onClose: () => void }) {
  const diary = useDiary();
  const locked = useLocked();
  const day = diary.day(date);
  const begun = useClock((c) => c.season !== 'before');
  const future = date > diary.today || !begun;
  const status = statusOf(day, diary.today);
  const { value, parts } = scoreDay(day, diary.settings);
  const [marking, setMarking] = useState(false);
  const [text, setText] = useState(day.note?.milestone ?? '');
  const save = () => {
    saveDay(date, { milestone: text.trim() });
    setMarking(false);
  };
  const facts = [
    day.tasks.length > 0 && `${day.tasksDone} of ${day.tasks.length} tasks`,
    day.habitsDue > 0 && `${day.habitsDone} of ${day.habitsDue} habits`,
    day.focusMinutes > 0 && `${duration(day.focusMinutes)} focused`,
    day.studyMinutes > 0 && `${duration(day.studyMinutes)} of study`,
    day.sleep && `${duration(day.sleep.minutes)} of sleep`,
    day.moveMinutes > 0 && `${duration(day.moveMinutes)} of movement`,
  ].filter(Boolean) as string[];
  return (
    <div className="w-[19rem] max-w-[calc(100vw-3.5rem)]">
      <header className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="font-serif text-[1.18rem] leading-snug font-medium">{fullDate(date)}</h2>
          <p className="t-note mt-0.5">
            Day {dayOfYear(date)}. {future ? `This page is ${daysAway(date, diary.today)}.` : `${status === 'quiet' && day.logged ? 'Noted, nothing to score' : STATUS_LABEL[status]}.`}
          </p>
        </div>
        {!future && day.scored && (
          <Ring value={value / 100} size={46} width={4} label="Activity score">
            <span className="t-figure text-[0.88rem]">{value}</span>
          </Ring>
        )}
        <button type="button" aria-label="Close" onClick={onClose} className="-mt-1.5 -mr-1.5 grid size-8 shrink-0 place-items-center rounded-lg text-ink-3 transition hover:bg-well hover:text-ink">
          <X size={16} strokeWidth={1.8} />
        </button>
      </header>
      {day.milestones.length > 0 && (
        <ul className="mt-3 space-y-1.5">
          {day.milestones.map((m, i) => (
            <li key={i} className="flex gap-2 font-serif text-[1rem] leading-snug">
              <Flag size={15} className="mt-0.5 shrink-0" style={{ color: 'var(--milestone)' }} aria-hidden /> {m}
            </li>
          ))}
        </ul>
      )}
      {future ? (
        <p className="t-label mt-3">
          {[day.tasks.length > 0 && `${day.tasks.length} ${day.tasks.length === 1 ? 'task' : 'tasks'} planned`, day.events.length > 0 && day.events.map((e) => e.title).join(', ')].filter(Boolean).join('. ') || 'Nothing planned yet.'}
        </p>
      ) : (
        <>
          {day.scored ? (
            <dl className="mt-4 space-y-2">
              {parts.map((p) => {
                const area = AREAS.find((a) => a.id === p.area)!;
                return (
                  <div key={p.area} className="grid grid-cols-[5.2rem_1fr_3.6rem] items-center gap-3 text-[0.84rem]" title={area.how}>
                    <dt className={p.inPlay ? '' : 'text-ink-3'}>{p.label}</dt>
                    <dd>{p.inPlay ? <Bar value={p.value} label={p.label} /> : <span className="t-note">{p.weight ? 'none planned' : 'not counted'}</span>}</dd>
                    <dd className="t-figure text-right text-[0.8rem] text-ink-2">{p.inPlay ? `${Math.round(p.value * p.weight)}/${p.weight}` : ''}</dd>
                  </div>
                );
              })}
            </dl>
          ) : (
            <p className="t-label mt-3 leading-relaxed">{day.note?.rest ? 'You marked this as a day of rest.' : day.logged ? 'What you noted is kept as it is. Only things that can be counted become a score.' : 'An empty page says nothing about how the day went. You can still add to it.'}</p>
          )}
          {(facts.length > 0 || day.mood) && (
            <p className="t-label mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 border-t pt-3">
              {day.mood && (
                <span className="inline-flex items-center gap-1.5 text-ink">
                  <MoodFace mood={day.mood.mood} size={18} /> {MOOD[day.mood.mood].label}
                </span>
              )}
              {facts.join(', ')}
            </p>
          )}
          {day.entries.slice(0, 2).map((e) => (
            <Link key={e.id} to={`/journal/${e.id}`} className="mt-2 block truncate rounded-md font-serif text-[0.98rem] italic transition hover:text-accent">
              {(!locked && e.title) || 'A page in the journal'}
            </Link>
          ))}
          {marking ? (
            <form
              className="mt-4 flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                save();
              }}
            >
              <Input autoFocus value={text} maxLength={390} placeholder="What made it matter?" aria-label="Milestone for this day" onChange={(e) => setText(e.target.value)} className="!h-9" />
              <Button type="submit" size="sm" variant="primary">
                Save
              </Button>
            </form>
          ) : (
            <div className="mt-4 -ml-2 flex flex-wrap gap-0.5">
              <Button size="sm" variant="ghost" icon={Leaf} aria-pressed={!!day.note?.rest} onClick={() => saveDay(date, { rest: !day.note?.rest })}>
                {day.note?.rest ? 'Not a rest day' : 'Mark as rest'}
              </Button>
              <Button size="sm" variant="ghost" icon={Flag} onClick={() => setMarking(true)}>
                {day.note?.milestone ? 'Edit milestone' : 'Milestone'}
              </Button>
            </div>
          )}
        </>
      )}
      <Link to={date === diary.today ? '/today' : `/today/${date}`} className="mt-3 flex h-10 items-center justify-between rounded-control bg-well px-3.5 text-[0.9rem] transition hover:bg-well-2">
        {future ? 'Plan this day' : 'Open this day'} <ArrowRight size={16} aria-hidden />
      </Link>
    </div>
  );
}
