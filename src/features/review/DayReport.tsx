import { ArrowRight, Check, Droplets, Flag, Footprints, GraduationCap, NotebookPen, Timer, type LucideIcon } from 'lucide-react';
import { Link } from 'react-router';
import { MovedOn, Rows } from '../today/Agenda';
import { markSeen, tellDay, type Told } from '../../logic/report';
import { moveTasks } from '../../logic/actions';
import type { Diary } from '../../logic/diary';
import { describeNight } from '../../logic/insights';
import { MOOD } from '../../data/constants';
import { addDays, duration, inWords, inYear, longDate, type DateKey } from '../../lib/dates';
import { Button } from '../../ui/button';
import { cn } from '../../ui/cn';
import { Fact, Facts, Panel, Tag } from '../../ui/display';
import { toastUndo } from '../../ui/toast';

const ICON: Record<Told['deeds'][number]['kind'], LucideIcon> = { milestone: Flag, study: GraduationCap, focus: Timer, move: Footprints, journal: NotebookPen, water: Droplets, sleep: Check };
const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** A day in review, put together from its records. Nothing here is typed in; a wrong status is corrected on the task itself. */
export function DayReport({ diary, date, i = 1 }: { diary: Diary; date: DateKey; i?: number }) {
  const r = tellDay(diary, date);
  const { day, by } = r;
  const s = diary.settings;
  const next = addDays(date, 1);
  const open = [...by.overdue, ...by.pending];
  const facts = [
    (day.tasksPlanned > 0 || day.tasks.length > 0) && { label: 'Tasks completed', value: day.tasksDone, detail: [open.length > 0 && `${open.length} unfinished`, by.skipped.length > 0 && `${by.skipped.length} skipped`, r.moved.length > 0 && `${r.moved.length} moved on`].filter(Boolean).join(', ') || 'Everything planned' },
    day.habitsDue > 0 && { label: 'Habits completed', value: day.habitsDone, detail: `of ${day.habitsDue}, ${Math.round((day.habitsDone / day.habitsDue) * 100)}%` },
    day.focusMinutes >= 1 && { label: 'Focus time', value: duration(day.focusMinutes), detail: `of ${duration(s.focusTarget)}` },
    day.water > 0 && { label: 'Water', value: `${day.water.toLocaleString('en-US')} ml`, detail: r.waterTarget ? `${Math.round((day.water / r.waterTarget) * 100)}% of ${r.waterTarget.toLocaleString('en-US')} ml` : 'no target set' },
    day.sleep && { label: 'Sleep', value: duration(day.sleep.minutes), detail: describeNight(day.sleep, s.timeFormat) },
    day.studyMinutes >= 1 && { label: 'Placement', value: duration(day.studyMinutes), detail: day.problems.length ? `${count(day.problems.filter((p) => p.status === 'solved').length, 'problem')} solved` : 'of study' },
    day.mood && { label: 'Mood', value: <span className="font-sans text-[1.15rem] tracking-normal">{MOOD[day.mood.mood].label}</span>, detail: day.mood.note || undefined },
  ].filter((f): f is Exclude<typeof f, false | null> => !!f);
  const nothing = !facts.length && !r.deeds.length && !day.tasks.length && !r.gone.length;
  const push = () => toastUndo(`${count(open.length, 'task')} moved to ${inWords(next, diary.today)}`, moveTasks(open, next));
  return (
    <Panel i={i} title={r.running ? 'Your day in review, so far' : 'Your day in review 🌙'} note={r.running ? `${longDate(date)}. It is written by itself when the day ends.` : longDate(date)}>
      {nothing ? (
        <p className="font-serif text-[1.08rem] leading-relaxed text-ink-2 italic">{r.running ? 'Nothing recorded yet. As you use Daybook, the day tells itself here.' : 'Nothing was recorded on this day. That is allowed.'}</p>
      ) : (
        <>
          {facts.length > 0 && (
            <Facts cols="grid-cols-2 sm:grid-cols-3">
              {facts.map((f) => (
                <Fact key={f.label} label={f.label} value={f.value} detail={f.detail} />
              ))}
            </Facts>
          )}
          {(by.completed.length > 0 || r.habits.length > 0 || r.deeds.length > 0 || r.gone.some((g) => g.status === 'completed')) && (
            <Part title={r.running ? 'You accomplished so far' : 'You accomplished'}>
              <Rows items={by.completed} />
              <ul>
                {r.gone.filter((g) => g.status === 'completed').map((g) => (
                  <Line key={g.key} icon={Check} text={g.title} />
                ))}
                {r.habits.map((h) => (
                  <Line key={`h${h}`} icon={Check} text={h} note="Habit" />
                ))}
                {r.deeds.map((d) => (
                  <Line key={d.id} icon={ICON[d.kind]} text={d.text} />
                ))}
              </ul>
            </Part>
          )}
          {by.pending.length > 0 && (
            <Part title="Still pending">
              <Rows items={by.pending} />
            </Part>
          )}
          {by.overdue.length > 0 && (
            <Part title={r.running ? 'Past their time' : 'Left unfinished'} note={r.running ? undefined : 'You can still tick, move or skip these.'}>
              <Rows items={by.overdue} />
            </Part>
          )}
          {by.skipped.length > 0 && (
            <Part title="Skipped">
              <Rows items={by.skipped} />
            </Part>
          )}
          {(r.moved.length > 0 || r.gone.some((g) => g.status !== 'completed')) && (
            <Part title="No longer on this day">
              <MovedOn list={r.moved} />
              <ul>
                {r.gone.filter((g) => g.status !== 'completed').map((g) => (
                  <li key={g.key} className="flex items-center gap-3 py-1.5 text-[0.93rem] text-ink-2">
                    <span className="flex-1">{g.title}</span>
                    <Tag>{g.status === 'skipped' ? 'Skipped, since deleted' : 'Since deleted'}</Tag>
                  </li>
                ))}
              </ul>
            </Part>
          )}
          {open.length > 0 && inYear(next) && next >= diary.today && (
            <Button size="sm" icon={ArrowRight} onClick={push} className="mt-4">
              Move the unfinished to {inWords(next, diary.today)}
            </Button>
          )}
        </>
      )}
      {!r.running && <p className="mt-6 border-t pt-5 text-center font-serif text-[1.12rem] leading-relaxed italic">{r.closing}</p>}
      {!r.running && diary.t.daily_reports[`report:${date}`] && !diary.t.daily_reports[`report:${date}`]!.seen && (
        <p className="mt-3 text-center">
          <Button size="sm" variant="ghost" onClick={() => markSeen(date)}>
            I have read it
          </Button>
        </p>
      )}
    </Panel>
  );
}

const Part = ({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) => (
  <section className="mt-6 border-t pt-4">
    <h3 className="font-serif text-[1.08rem] font-medium">{title}</h3>
    {note && <p className="t-note">{note}</p>}
    <div className="mt-1">{children}</div>
  </section>
);
const Line = ({ icon: Icon, text, note }: { icon: LucideIcon; text: string; note?: string }) => (
  <li className="flex items-center gap-3 py-1.5">
    <span className="grid size-[21px] shrink-0 place-items-center text-accent">
      <Icon size={16} strokeWidth={1.8} aria-hidden />
    </span>
    <span className={cn('min-w-0 flex-1')}>{text}</span>
    {note && <span className="t-note">{note}</span>}
  </li>
);

/** One earlier report in a line, for the history. */
export function ReportLine({ diary, date }: { diary: Diary; date: DateKey }) {
  const { day, by } = tellDay(diary, date);
  const words = [
    day.tasksDone > 0 && `${count(day.tasksDone, 'task')} completed`,
    by.overdue.length > 0 && `${by.overdue.length} unfinished`,
    by.skipped.length > 0 && `${by.skipped.length} skipped`,
    day.habitsDone > 0 && `${count(day.habitsDone, 'habit')} kept`,
    day.focusMinutes >= 1 && `${duration(day.focusMinutes)} focus`,
    day.water > 0 && `${day.water.toLocaleString('en-US')} ml`,
  ].filter(Boolean);
  return (
    <Link to={`/review/daily?date=${date}`} className="flex flex-wrap items-baseline gap-x-5 gap-y-0.5 rounded-lg py-3 transition hover:text-accent">
      <span className="w-52 shrink-0 font-serif">{longDate(date).replace(/, 2027$/, '')}</span>
      <span className="t-note min-w-0 flex-1">{words.join(', ') || 'Noted, with nothing to count'}</span>
    </Link>
  );
}
