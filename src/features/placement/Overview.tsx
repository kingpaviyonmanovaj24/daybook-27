import { ArrowRight, CalendarClock, Check, FileText, Plus, RotateCcw } from 'lucide-react';
import { useMemo, type ReactNode } from 'react';
import { Link } from 'react-router';
import { Out, plural } from './parts';
import { Targets } from './Planner';
import { addProblem, editProblem } from './Problems';
import { useDiary, type Diary } from '../../logic/diary';
import { finishStudy } from '../../logic/actions';
import { preparation, studyName, type Weighted } from '../../logic/placement';
import { newId, patch, rows, saveSettings } from '../../data/store';
import { TRACK } from '../../data/constants';
import type { Settings } from '../../data/types';
import { clockTime, duration, hours, mediumDate } from '../../lib/dates';
import { Button } from '../../ui/button';
import { cn } from '../../ui/cn';
import { Bar, Fact, Fold, Panel, Ring } from '../../ui/display';
import { AddLine, DraftText, InlineText, Input, Segmented, Tick } from '../../ui/forms';

const WHERE: Record<string, string> = { dsa: '/placement/dsa', core: '/placement/core', language: '/placement/language', ai: '/placement/ai', projects: '/placement/projects', mocks: '/placement/interviews', questions: '/placement/interviews', resume: '/placement#resume' };

export function Overview() {
  const diary = useDiary();
  const p = useMemo(() => preparation(diary), [diary]);
  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] [&>*]:min-w-0">
      <div className="grid gap-5">
        <Panel i={1}>
          <div className="grid gap-x-10 gap-y-7 md:grid-cols-[13rem_1fr]">
            <div className="flex flex-col items-center justify-center text-center">
              <Ring value={p.overall} size={168} width={9} label="Overall preparation">
                <span className="block">
                  <span className="t-figure text-[2.6rem] leading-none">{Math.round(p.overall * 100)}</span>
                  <span className="t-figure ml-0.5 text-[1.1rem] text-ink-3">%</span>
                </span>
              </Ring>
              <p className="mt-4 font-serif text-[1.15rem]">{mood(p.overall, p.days)}</p>
            </div>
            <Breakdown parts={p.areas} title="Preparation" note="Each area counts by its weight. Finish the concepts in a topic and it moves." />
          </div>
          <dl className="mt-7 grid grid-cols-2 gap-x-6 gap-y-6 border-t pt-6 sm:grid-cols-3 lg:grid-cols-6">
            <Fact label="Days" value={p.days} detail="of preparation" />
            <Fact label="Study" value={hours(p.studyMinutes)} detail="hours" />
            <Fact label="Topics" value={p.topicsDone} detail={`${p.topics - p.topicsDone} remaining`} />
            <Fact label="Problems" value={p.solved} detail={p.attempted > p.solved ? `of ${p.attempted} tried` : 'solved'} />
            <Fact label="Projects" value={p.projectsDone} detail={p.projects ? `of ${p.projects} finished` : 'none added yet'} />
            <Fact label="Mocks" value={p.mocks.length} detail="recorded" />
          </dl>
        </Panel>
        <Panel i={3}>
          <div className="grid gap-x-10 gap-y-6 md:grid-cols-[13rem_1fr]">
            <div>
              <h2 className="t-section">Readiness</h2>
              <p className="mt-3">
                <span className="t-figure text-[2.6rem] leading-none">{Math.round(p.readiness * 100)}</span>
                <span className="t-figure ml-0.5 text-[1.1rem] text-ink-3">%</span>
              </p>
              <p className="t-label mt-2 leading-relaxed">How close you are to walking into an interview: what you know, and how well you can show it.</p>
            </div>
            <Breakdown parts={p.readinessParts} title="Readiness" />
          </div>
        </Panel>
        <Resume />
      </div>
      <div className="grid gap-5 md:max-xl:grid-cols-2">
        <Next diary={diary} />
        <Targets diary={diary} at={diary.today} i={4} />
      </div>
    </div>
  );
}

const mood = (value: number, days: number) => (!days && value === 0 ? 'Every start looks like this' : value < 0.15 ? 'Foundations first' : value < 0.4 ? 'Finding your rhythm' : value < 0.65 ? 'Past the halfway bend' : value < 0.9 ? 'Nearly interview ready' : 'Ready for the room');

function Breakdown({ parts, title, note }: { parts: Weighted[]; title: string; note?: string }) {
  return (
    <div>
      <ul aria-label={`${title}, part by part`} className="space-y-3.5">
        {parts.map((a) => {
          const to = WHERE[a.id];
          const name = (
            <span className="flex items-baseline justify-between gap-3">
              <span>
                {a.label} <span className="t-note ml-1">{a.weight}%</span>
              </span>
              <span className="t-figure text-[0.88rem]">{Math.round(a.value * 100)}%</span>
            </span>
          );
          return (
            <li key={a.id}>
              {to ? (
                <Link to={to} className="block rounded-md transition hover:text-accent">
                  {name}
                </Link>
              ) : (
                name
              )}
              <Bar value={a.value} label={a.label} className="mt-1.5" />
              <p className="t-note mt-1">{a.detail}</p>
            </li>
          );
        })}
      </ul>
      {note && <p className="t-note mt-4">{note}</p>}
    </div>
  );
}

/** What deserves the next hour: today's sessions, then what is due for another look. */
function Next({ diary }: { diary: Diary }) {
  const { today, settings: s } = diary;
  const study = diary.day(today).study.filter((x) => !x.done);
  const topics = rows<'placement_topics'>(diary.t.placement_topics).filter((t) => t.reviseOn && t.reviseOn <= today).sort((a, b) => (a.reviseOn! < b.reviseOn! ? -1 : 1));
  const problems = rows<'placement_problems'>(diary.t.placement_problems).filter((x) => x.revision === 'due').sort((a, b) => (a.date < b.date ? -1 : 1));
  const going = rows<'placement_topics'>(diary.t.placement_topics).filter((t) => t.status === 'learning' || t.status === 'practising').sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
  const none = !study.length && !topics.length && !problems.length;
  return (
    <Panel
      i={2}
      title="Next"
      actions={
        <Button size="sm" variant="primary" icon={Plus} onClick={() => addProblem()}>
          Log a problem
        </Button>
      }
    >
      <ul className="-my-1">
        {study.map((x) => (
          <Row key={x.id} icon={<Tick checked={false} size={20} label={`Finish ${studyName(x)}`} onChange={() => finishStudy(x, true)} />} to="/placement/planner" title={studyName(x)} note={`${x.start ? `${clockTime(x.start, s.timeFormat)}, ` : ''}${duration(x.planned)} planned today`} />
        ))}
        {topics.slice(0, 4).map((t) => (
          <Row key={t.id} icon={<RotateCcw size={16} strokeWidth={1.8} className="text-ink-3" aria-hidden />} to={`/placement/${t.track}?topic=${t.id}`} title={`Revise ${t.name}`} note={t.reviseOn === today ? 'Due today' : `Due since ${mediumDate(t.reviseOn!)}`} />
        ))}
        {problems.slice(0, 4).map((x) => (
          <li key={x.id} className="flex items-center gap-3 py-2">
            <span className="grid w-5 place-items-center">
              <RotateCcw size={16} strokeWidth={1.8} className="text-ink-3" aria-hidden />
            </span>
            <button type="button" onClick={() => editProblem(x)} className="min-w-0 flex-1 rounded-md text-left leading-tight transition hover:text-accent">
              <span className="block truncate">{x.title}</span>
              <span className="t-note">Solve it once more</span>
            </button>
            <Button size="sm" variant="ghost" icon={Check} onClick={() => patch('placement_problems', x.id, { revision: 'revised' })}>
              Done
            </Button>
          </li>
        ))}
        {none &&
          (going.length ? (
            going.slice(0, 3).map((t) => <Row key={t.id} icon={<ArrowRight size={16} strokeWidth={1.8} className="text-ink-3" aria-hidden />} to={`/placement/${t.track}?topic=${t.id}`} title={`Continue ${t.name}`} note={`${TRACK[t.track].label}, ${t.checklist.filter((c) => !c.done)[0]?.text ?? 'ready to complete'}`} />)
          ) : (
            <Row icon={<CalendarClock size={16} strokeWidth={1.8} className="text-ink-3" aria-hidden />} to="/placement/dsa?topic=dsa-arrays" title="Begin with Arrays" note="Most other topics lean on it" />
          ))}
      </ul>
      {topics.length + problems.length > 8 && <p className="t-note mt-2">{plural(topics.length + problems.length, 'item')} waiting to be revised in all.</p>}
    </Panel>
  );
}
const Row = ({ icon, to, title, note }: { icon: ReactNode; to: string; title: string; note: string }) => (
  <li className="flex items-center gap-3 py-2">
    <span className="grid w-5 place-items-center">{icon}</span>
    <Link to={to} className="min-w-0 flex-1 rounded-md leading-tight transition hover:text-accent">
      <span className="block truncate">{title}</span>
      <span className="t-note">{note}</span>
    </Link>
  </li>
);

const RESUME: { id: Settings['resume']['status']; label: string }[] = [
  { id: 'not-started', label: 'Not started' },
  { id: 'drafting', label: 'Drafting' },
  { id: 'reviewed', label: 'Reviewed' },
  { id: 'ready', label: 'Ready' },
];
function Resume() {
  const diary = useDiary();
  const { resume } = diary.settings;
  const save = (change: Partial<Settings['resume']>) => saveSettings({ resume: { ...resume, ...change, updatedOn: diary.today } });
  const done = resume.checklist.filter((c) => c.done).length;
  return (
    <Panel
      id="resume"
      i={5}
      title={
        <span className="flex items-center gap-2.5">
          <FileText size={18} strokeWidth={1.6} className="text-accent" aria-hidden /> Resume
        </span>
      }
      note={resume.updatedOn ? `Last touched ${mediumDate(resume.updatedOn)}` : `${done} of ${resume.checklist.length} checks done`}
      actions={<Segmented size="sm" value={resume.status} onChange={(status) => save({ status })} label="Resume status" options={RESUME} />}
    >
      <ul className="grid gap-x-8 sm:grid-cols-2">
        {resume.checklist.map((c) => (
          <li key={c.id} className="group flex items-start gap-3 py-1.5">
            <span className="mt-0.5">
              <Tick square size={19} checked={c.done} label={c.text} onChange={(v) => save({ checklist: resume.checklist.map((x) => (x.id === c.id ? { ...x, done: v } : x)), status: resume.status === 'not-started' && v ? 'drafting' : resume.status })} />
            </span>
            <InlineText saved={c.text} label="Resume check" onSave={(text) => save({ checklist: resume.checklist.map((x) => (x.id === c.id ? { ...x, text } : x)) })} className={cn('min-w-0 flex-1', c.done && 'text-ink-2')} />
          </li>
        ))}
      </ul>
      <div className="mt-2">
        <Fold summary="Link, notes and more checks">
          <div className="space-y-3 pt-1">
            <AddLine placeholder="Add a check" onAdd={(text) => save({ checklist: [...resume.checklist, { id: newId(), text, done: false }] })} />
            <div className="flex items-center gap-3">
              <Input value={resume.url} maxLength={390} inputMode="url" placeholder="Link to the latest version" aria-label="Link to your resume" onChange={(e) => save({ url: e.target.value })} />
              {resume.url && <Out url={resume.url} className="shrink-0">Open</Out>}
            </div>
            <DraftText minRows={2} saved={resume.notes} onSave={(notes) => save({ notes })} placeholder="What to change next time" aria-label="Resume notes" />
          </div>
        </Fold>
      </div>
    </Panel>
  );
}
