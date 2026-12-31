import { ArrowRight, Pencil, Trash2 } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { Reflection } from './Reflection';
import { useLocked } from '../journal/lock';
import { build, patch, put, remove, rows, write } from '../../data/store';
import { ACHIEVEMENT_KINDS, MOOD } from '../../data/constants';
import type { Achievement } from '../../data/types';
import type { Diary } from '../../logic/diary';
import { summarise } from '../../logic/insights';
import { yearJourney } from '../../logic/journey';
import { projectDone } from '../../logic/placement';
import { yearStats } from '../../logic/year';
import { hours, LAST_DAY, mediumDate, shortDate, YEAR_DAYS, type DateKey } from '../../lib/dates';
import { IconButton } from '../../ui/button';
import { step } from '../../ui/cn';
import { DateField } from '../../ui/dates';
import { Fact, Facts, Panel } from '../../ui/display';
import { AddLine, DraftText, InlineText } from '../../ui/forms';
import { Popover } from '../../ui/overlay';
import { toastUndo } from '../../ui/toast';

type Kind = Achievement['kind'];
const EMPTY: Record<Kind, string> = {
  achievement: 'The things you worked for and got.',
  skill: 'What your hands and head can do now.',
  book: 'Add them as you finish them.',
  personal: 'Firsts, lasts and thresholds.',
  memorable: 'Days you would live again.',
  lesson: 'What this year taught you, often the hard way.',
};

/** The whole year on one page. Lists are written by hand; everything counted is counted from the records. */
export function Retrospective({ diary }: { diary: Diary }) {
  const locked = useLocked();
  const { today, t } = diary;
  const over = today === LAST_DAY;
  const year = useMemo(() => summarise(diary, YEAR_DAYS), [diary]);
  const stats = useMemo(() => yearStats(diary), [diary]);
  const climb = useMemo(() => yearJourney(diary), [diary]);
  const reached = rows<'goals'>(t.goals).filter((g) => g.status === 'completed');
  const built = rows<'projects'>(t.projects).filter((p) => p.status === 'live' || projectDone(p));
  const solved = rows<'placement_problems'>(t.placement_problems).filter((p) => p.status === 'solved');
  const levels = (['easy', 'medium', 'hard'] as const).map((d) => ({ d, n: solved.filter((p) => p.difficulty === d).length })).filter((x) => x.n);
  const list = rows<'achievements'>(t.achievements).slice().sort((a, b) => (a.date < b.date ? -1 : 1));
  // days that already carry a mark of their own, offered for the list of memorable days and never added by themselves
  const stood = useMemo(() => {
    const known = new Set(list.filter((a) => a.kind === 'memorable').map((a) => a.date));
    const found = new Map<DateKey, string>();
    for (const n of rows<'day_notes'>(t.day_notes)) if (n.milestone && !known.has(n.date)) found.set(n.date, n.milestone);
    if (!locked) for (const e of rows<'journal_entries'>(t.journal_entries)) if (e.favorite && e.title && !known.has(e.date) && !found.has(e.date)) found.set(e.date, e.title);
    return [...found].sort((a, b) => (a[0] < b[0] ? 1 : -1)).slice(0, 4);
  }, [t, list, locked]);
  const mood = year.moods.slice().sort((a, b) => b.days - a.days)[0];

  const own = (kind: Kind, i: number, extra?: ReactNode) => {
    const k = ACHIEVEMENT_KINDS.find((x) => x.id === kind)!;
    const mine = list.filter((a) => a.kind === kind);
    return (
      <Panel key={kind} i={i} title={k.plural} note={mine.length ? undefined : EMPTY[kind]}>
        <ul className="divide-y">
          {mine.map((a) => (
            <Line key={a.id} a={a} today={today} />
          ))}
        </ul>
        <AddLine placeholder={k.prompt} label={`Add: ${k.label}`} onAdd={(title) => put('achievements', { kind, title, note: '', date: today })} className={mine.length ? 'mt-2 border-t pt-3' : ''} />
        {extra}
      </Panel>
    );
  };

  return (
    <>
      <Panel i={1} title={over ? '2027 in numbers' : '2027 so far, in numbers'} note={`Counted from ${stats.active} ${stats.active === 1 ? 'day' : 'days'} with something recorded.`}>
        <Facts cols="grid-cols-2 sm:grid-cols-4 xl:grid-cols-8">
          <Fact label="Tasks finished" value={year.tasksDone.toLocaleString('en-US')} />
          <Fact label="Focus" value={hours(year.focusMinutes)} unit="hours" />
          <Fact label="Study" value={hours(year.studyMinutes)} unit="hours" />
          <Fact label="Journal" value={year.entries.length.toLocaleString('en-US')} unit={year.entries.length === 1 ? 'page' : 'pages'} />
          <Fact label="Habits kept" value={year.habitsDone.toLocaleString('en-US')} />
          <Fact label="Longest streak" value={stats.streak.best} unit={stats.streak.best === 1 ? 'day' : 'days'} />
          <Fact label="The climb" value={`${climb.percent}%`} />
          <Fact label="Usual mood" value={<span className="font-sans tracking-normal">{mood ? MOOD[mood.mood].label : 'None yet'}</span>} />
        </Facts>
      </Panel>
      <div className="mt-5 grid items-start gap-5 md:grid-cols-2 xl:grid-cols-3 [&>*]:min-w-0">
        {own('achievement', 2)}
        <Panel i={3} title="Goals accomplished" note={reached.length ? undefined : 'Goals you mark as reached gather here.'}>
          <ul className="divide-y">
            {reached.map((g) => (
              <li key={g.id}>
                <Link to={`/goals/${g.id}`} className="flex items-baseline justify-between gap-4 rounded-md py-2 hover:text-accent">
                  <span className="min-w-0">{g.title}</span>
                  <span className="t-note shrink-0">{g.completedOn && shortDate(g.completedOn)}</span>
                </Link>
              </li>
            ))}
          </ul>
          {!reached.length && <More to="/goals">See your goals</More>}
        </Panel>
        {own('skill', 4)}
        {own('book', 5)}
        <Panel i={6} title="Projects built" note={built.length ? undefined : 'Projects that go live, or have every step done.'}>
          <ul className="divide-y">
            {built.map((p) => (
              <li key={p.id} className="py-2">
                {p.name}
                {p.tech.length > 0 && <span className="t-note block">{p.tech.join(', ')}</span>}
              </li>
            ))}
          </ul>
          {!built.length && <More to="/placement/projects">See your projects</More>}
        </Panel>
        <Panel i={7} title="Problems solved" note={solved.length ? undefined : 'Counted from your problem log.'}>
          {solved.length > 0 ? (
            <>
              <p className="t-figure text-[2.6rem] leading-none">{solved.length}</p>
              <p className="mt-2.5 text-ink-2">{levels.map((l) => `${l.n} ${l.d}`).join(', ')}</p>
            </>
          ) : (
            <More to="/placement/dsa">Open the problem log</More>
          )}
        </Panel>
        {own('personal', 8)}
        {own(
          'memorable',
          9,
          stood.length > 0 && (
            <div className="mt-3 border-t pt-3">
              <p className="t-note mb-2">Days you already marked. Add one with a click.</p>
              <ul className="space-y-1.5">
                {stood.map(([date, title]) => (
                  <li key={date}>
                    <button type="button" onClick={() => write([{ table: 'achievements', put: [build('achievements', { kind: 'memorable', title, note: '', date })] }])} className="flex w-full items-baseline justify-between gap-3 rounded-lg bg-well px-3 py-1.5 text-left text-[0.92rem] transition hover:bg-well-2">
                      <span className="min-w-0 truncate">{title}</span>
                      <span className="t-note shrink-0">{shortDate(date)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ),
        )}
        {own('lesson', 10)}
      </div>
      <div className="mx-auto mt-8 max-w-3xl">
        <Reflection span="yearly" at={today.slice(0, 4)} title="The year in my own words" date={today} i={11} />
      </div>
    </>
  );
}

const More = ({ to, children }: { to: string; children: ReactNode }) => (
  <Link to={to} className="inline-flex items-center gap-1.5 rounded-md text-[0.92rem] text-ink-2 underline decoration-line underline-offset-4 hover:text-ink">
    {children} <ArrowRight size={14} aria-hidden />
  </Link>
);

function Line({ a, today }: { a: Achievement; today: DateKey }) {
  const [open, setOpen] = useState(false);
  return (
    <li className="group py-1.5">
      <div className="flex items-start gap-1.5">
        <InlineText saved={a.title} onSave={(title) => patch('achievements', a.id, { title })} label="Title" className="-mx-1.5 min-w-0 flex-1 px-1.5 py-1 leading-snug" />
        <Popover
          open={open}
          onOpenChange={setOpen}
          align="end"
          className="w-[19.5rem] space-y-3"
          trigger={
            <button type="button" aria-label={`${mediumDate(a.date)}. Change the date or add a note`} className="t-note mt-1 flex shrink-0 items-center gap-1.5 rounded-md px-1.5 py-0.5 transition hover:bg-well hover:text-ink">
              {shortDate(a.date)} <Pencil size={11} className="opacity-0 transition group-hover:opacity-70" aria-hidden />
            </button>
          }
        >
          <DateField value={a.date} max={today} quick={false} label="Date" onChange={(date) => date && patch('achievements', a.id, { date })} />
          <DraftText minRows={3} saved={a.note} onSave={(note) => patch('achievements', a.id, { note })} aria-label="Note" placeholder="Anything worth adding" />
          <div className="flex justify-end">
            <IconButton icon={Trash2} label="Delete" onClick={() => (setOpen(false), toastUndo('Deleted', remove('achievements', a.id)))} />
          </div>
        </Popover>
      </div>
      {a.note && (
        <p className="t-label pb-1 whitespace-pre-line" style={step(0)}>
          {a.note}
        </p>
      )}
    </li>
  );
}
