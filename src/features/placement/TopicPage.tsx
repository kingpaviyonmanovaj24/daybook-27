import { ChevronRight, Plus } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { Confidence, LEVELS, plural, statusOptions } from './parts';
import { ProblemLog } from './Problems';
import { TopicSheet } from './TopicSheet';
import { useDiary, type Diary } from '../../logic/diary';
import { problemsByTopic, topicsIn, topicValue } from '../../logic/placement';
import { patch, put } from '../../data/store';
import { TOPIC_STATE, TRACK } from '../../data/constants';
import type { Topic } from '../../data/types';
import { mediumDate, relativeDay } from '../../lib/dates';
import { Button } from '../../ui/button';
import { cn, tintVar } from '../../ui/cn';
import { Bar, Fact, Panel } from '../../ui/display';
import { AddLine, Segmented, Select } from '../../ui/forms';

const mean = (l: number[]) => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : 0);

export function TopicPage({ track }: { track: Topic['track'] }) {
  const diary = useDiary();
  const [params, setParams] = useSearchParams();
  const [show, setShow] = useState<'all' | 'going' | 'revise' | 'solid'>('all');
  const [adding, setAdding] = useState(false);
  const topics = topicsIn(diary, track);
  const problems = problemsByTopic(diary);
  const due = (t: Topic) => !!t.reviseOn && t.reviseOn <= diary.today;
  const list = topics.filter((t) => show === 'all' || (show === 'solid' ? t.status === 'solid' : show === 'revise' ? due(t) || t.status === 'revising' : t.status !== 'new' && t.status !== 'solid'));
  const open = params.get('topic');
  const openTopic = open ? (diary.t.placement_topics[open] as Topic | undefined) : undefined;
  const rated = topics.filter((t) => t.confidence > 0);
  const all = topics.flatMap((t) => problems.get(t.id) ?? []);
  const concepts = topics.flatMap((t) => t.checklist);
  const show1 = (id: string | null) => setParams(id ? { topic: id } : {}, { replace: true, state: { stay: true } });
  return (
    <div className="grid gap-5">
      <Panel i={1}>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-6 sm:grid-cols-4">
          <Fact label="Completed" value={`${topics.filter((t) => t.status === 'solid').length}/${topics.length}`} detail={track === 'core' ? 'subjects' : 'topics'} />
          <Fact label="Concepts learned" value={concepts.filter((c) => c.done).length} detail={`of ${concepts.length} on the list`} />
          {track === 'dsa' || track === 'language' ? <Fact label="Problems solved" value={all.filter((p) => p.status === 'solved').length} detail={`${plural(all.length, 'problem')} tried`} /> : <Fact label="Progress" value={`${Math.round(mean(topics.map(topicValue)) * 100)}%`} detail="across all of them" />}
          <Fact label="Confidence" value={rated.length ? mean(rated.map((t) => t.confidence)).toFixed(1) : '\u2013'} detail={rated.length ? `of 5, over ${rated.length} rated` : 'Rate a topic to begin'} />
        </dl>
      </Panel>
      <Panel
        i={2}
        title={track === 'core' ? 'Subjects' : 'Topics'}
        actions={
          <>
            <Segmented size="sm" value={show} onChange={setShow} label="Which topics" options={[{ id: 'all', label: 'All' }, { id: 'going', label: 'In progress' }, { id: 'revise', label: 'To revise' }, { id: 'solid', label: 'Completed' }]} />
            <Button size="sm" icon={Plus} onClick={() => setAdding((a) => !a)}>
              Topic
            </Button>
          </>
        }
      >
        {adding && (
          <AddLine
            placeholder={`Add a topic to ${TRACK[track].label}`}
            className="mb-3 rounded-well bg-well px-3 py-1.5"
            onAdd={(name) => {
              const row = put('placement_topics', { track, name, status: 'new', confidence: 0, checklist: [], reviseOn: null, revisedOn: null, notes: '', resources: [], projectIds: [], custom: true, completedOn: null, order: Math.max(0, ...topics.map((t) => t.order)) + 1 });
              setAdding(false);
              show1(row.id);
            }}
          />
        )}
        {list.length ? (
          <ul className="-mx-3">
            {list.map((t) => (
              <TopicRow key={t.id} t={t} diary={diary} due={due(t)} counts={LEVELS.map((l) => (problems.get(t.id) ?? []).filter((p) => p.status === 'solved' && p.difficulty === l.id).length)} onOpen={() => show1(t.id)} withProblems={track === 'dsa' || track === 'language'} />
            ))}
          </ul>
        ) : (
          <p className="t-label py-6 text-center">{show === 'solid' ? 'The first one you complete will stand here.' : show === 'revise' ? 'Nothing is waiting to be revised.' : 'Nothing is under way. Open a topic and tick its first concept.'}</p>
        )}
      </Panel>
      {track === 'dsa' && <ProblemLog i={3} />}
      <TopicSheet topic={openTopic} onClose={() => show1(null)} />
    </div>
  );
}

function TopicRow({ t, diary, due, counts, onOpen, withProblems }: { t: Topic; diary: Diary; due: boolean; counts: number[]; onOpen: () => void; withProblems: boolean }) {
  const learned = t.checklist.filter((c) => c.done).length;
  const value = topicValue(t);
  return (
    <li className={cn('group relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-5 gap-y-2 rounded-well px-3 py-2 transition-colors hover:bg-well', withProblems ? 'lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)_9.6rem_2.6rem_6.6rem_6.2rem_1rem]' : 'lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)_9.6rem_2.6rem_6.2rem_1rem]')}>
      <div className="min-w-0">
        <button type="button" onClick={onOpen} className="block max-w-full rounded-md text-left leading-snug after:absolute after:inset-0 after:content-[''] lg:truncate">
          {t.name}
        </button>
        <span className="t-note">{t.checklist.length ? `${learned} of ${t.checklist.length} concepts` : TOPIC_STATE[t.status].label}</span>
      </div>
      <div className="order-3 col-span-2 flex items-center gap-3 lg:order-none lg:col-span-1">
        <Bar value={value} tint={t.status === 'solid' ? 'sage' : undefined} label={`${t.name} progress`} className="flex-1" />
        <span className="t-figure w-9 text-right text-[0.82rem] text-ink-2">{Math.round(value * 100)}%</span>
      </div>
      <span className="relative z-[1]">
        <Select size="sm" value={t.status} onChange={(status) => patch('placement_topics', t.id, { status })} options={statusOptions} label={`Status of ${t.name}`} />
      </span>
      <span className="relative z-[1] hidden lg:block">
        <Confidence value={t.confidence} />
      </span>
      {withProblems && (
        <span className="hidden items-center gap-3 lg:flex" role="img" aria-label={`Solved: ${counts[0]} easy, ${counts[1]} medium, ${counts[2]} hard`}>
          {LEVELS.map((l, i) => (
            <span key={l.id} className={cn('t-figure flex items-center gap-1 text-[0.82rem]', !counts[i] && 'text-ink-3')}>
              <span className="size-1.5 rounded-full" style={{ background: tintVar(l.tint), opacity: counts[i] ? 1 : 0.4 }} />
              {counts[i]}
            </span>
          ))}
        </span>
      )}
      <span className={cn('t-note hidden text-right lg:block', due && 'text-ink')}>{t.reviseOn ? (due ? 'Revise now' : `Revise ${relativeDay(t.reviseOn, diary.today) === 'Tomorrow' ? 'tomorrow' : mediumDate(t.reviseOn).split(', ')[1]}`) : ''}</span>
      <ChevronRight size={15} className="hidden text-ink-3 transition group-hover:translate-x-0.5 lg:block" aria-hidden />
    </li>
  );
}
