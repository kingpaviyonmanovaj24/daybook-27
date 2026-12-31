import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { create } from 'zustand';
import { Level, LEVELS, Out, plural } from './parts';
import { Form, TitleInput } from '../capture/parts';
import { useDiary } from '../../logic/diary';
import { topicsIn } from '../../logic/placement';
import { patch, put, remove, rows, type Draft } from '../../data/store';
import type { Problem } from '../../data/types';
import { useToday } from '../../lib/clock';
import { mediumDate } from '../../lib/dates';
import { Button, IconButton } from '../../ui/button';
import { DateField } from '../../ui/dates';
import { Empty, Panel, Tag } from '../../ui/display';
import { Field, Input, MaybeSelect, Segmented, Select, Textarea } from '../../ui/forms';
import { Dialog } from '../../ui/overlay';
import { toast, toastUndo } from '../../ui/toast';

const useProblem = create<{ open: boolean; editing: Problem | null; topicId: string | null }>()(() => ({ open: false, editing: null, topicId: null }));
export const addProblem = (topicId: string | null = null) => useProblem.setState({ open: true, editing: null, topicId });
export const editProblem = (editing: Problem) => useProblem.setState({ open: true, editing, topicId: editing.topicId });

export function ProblemDialog() {
  const { open, editing, topicId } = useProblem();
  const close = () => useProblem.setState({ open: false });
  return (
    <Dialog open={open} onOpenChange={(o) => !o && close()} title={editing ? 'Edit problem' : 'Log a problem'} size="md">
      <ProblemForm key={editing?.id ?? 'new'} editing={editing} topicId={topicId} onClose={close} />
    </Dialog>
  );
}

const SOURCES = ['LeetCode', 'GeeksforGeeks', 'HackerRank', 'Codeforces', 'CodeChef', 'InterviewBit', 'Textbook', 'College lab'];
function ProblemForm({ editing, topicId, onClose }: { editing: Problem | null; topicId: string | null; onClose: () => void }) {
  const diary = useDiary();
  const today = useToday();
  const topics = [...topicsIn(diary, 'dsa'), ...topicsIn(diary, 'language')].map((t) => ({ id: t.id, label: t.name }));
  const lastSource = useMemo(() => rows<'placement_problems'>(diary.t.placement_problems).slice().sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))[0]?.source ?? '', []);
  const [p, set] = useState<Draft<'placement_problems'>>(() => editing ?? { topicId: topicId ?? topics[0]?.id ?? 'dsa-arrays', title: '', source: lastSource, difficulty: 'medium', status: 'solved', revision: 'none', date: today, url: '', notes: '' });
  const [tried, setTried] = useState(false);
  const change = (c: Partial<Draft<'placement_problems'>>) => set((s) => ({ ...s, ...c }));
  const save = () => {
    setTried(true);
    if (!p.title.trim()) return;
    put('placement_problems', { ...p, title: p.title.trim() });
    const topic = diary.t.placement_topics[p.topicId];
    // the first problem on an untouched topic means it has begun
    if (topic?.status === 'new') patch('placement_topics', topic.id, { status: 'learning' });
    onClose();
    if (!editing) toast(p.status === 'solved' ? 'Solved, and written down' : 'Attempt written down', { kind: 'done' });
  };
  return (
    <Form
      onSubmit={save}
      onCancel={onClose}
      submit={editing ? 'Save changes' : 'Log problem'}
      onDelete={
        editing
          ? () => {
              onClose();
              toastUndo('Problem removed', remove('placement_problems', editing.id));
            }
          : undefined
      }
    >
      <TitleInput value={p.title} onChange={(title) => change({ title })} label="Problem" placeholder="Which problem?" error={tried && !p.title.trim() ? 'Give the problem a name.' : null} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Topic" group>
          <Select value={p.topicId} onChange={(id) => change({ topicId: id })} options={topics} label="Topic" />
        </Field>
        <Field label="Day" group>
          <DateField value={p.date} max={today} onChange={(d) => d && change({ date: d })} label="Day" quick={false} />
        </Field>
        <Field label="Outcome" group>
          <Segmented value={p.status} onChange={(status) => change({ status })} label="Outcome" className="w-full" options={[{ id: 'solved', label: 'Solved' }, { id: 'attempted', label: 'Attempted' }]} />
        </Field>
        <Field label="Difficulty" group>
          <Segmented value={p.difficulty} onChange={(difficulty) => change({ difficulty })} label="Difficulty" className="w-full" options={LEVELS} />
        </Field>
        <Field label="Source" optional>
          <Input value={p.source} list="problem-sources" maxLength={120} onChange={(e) => change({ source: e.target.value })} placeholder="Where it is from" />
        </Field>
        <Field label="Revision" group>
          <Segmented value={p.revision} onChange={(revision) => change({ revision })} label="Revision" className="w-full" options={[{ id: 'none', label: 'None' }, { id: 'due', label: 'Due' }, { id: 'revised', label: 'Revised' }]} />
        </Field>
      </div>
      <datalist id="problem-sources">
        {SOURCES.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>
      <Field label="Link to the problem or your solution" optional>
        <Input value={p.url} maxLength={390} inputMode="url" onChange={(e) => change({ url: e.target.value })} placeholder="https://" />
      </Field>
      <Field label="Notes" optional>
        <Textarea value={p.notes} minRows={3} onChange={(e) => change({ notes: e.target.value })} placeholder="The idea, the complexity, what tripped you up" />
      </Field>
    </Form>
  );
}

export function ProblemRow({ p, topic }: { p: Problem; topic?: string }) {
  return (
    <li className="flex items-start gap-3 py-2.5">
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <span className="min-w-0 break-words">{p.title}</span>
          <Level of={p.difficulty} />
          {p.status === 'attempted' && <Tag>Attempted</Tag>}
          {p.revision === 'revised' && <Tag tint="sage">Revised</Tag>}
        </p>
        <p className="t-note mt-0.5 flex flex-wrap items-center gap-x-3">
          <span>{[mediumDate(p.date), topic, p.source].filter(Boolean).join(', ')}</span>
          {p.url && <Out url={p.url} className="max-w-52" />}
        </p>
        {p.notes && <p className="t-label mt-1 line-clamp-2 whitespace-pre-line">{p.notes}</p>}
      </div>
      {p.revision === 'due' && (
        <Button size="sm" onClick={() => patch('placement_problems', p.id, { revision: 'revised' })}>
          Revised
        </Button>
      )}
      <IconButton icon={Pencil} label={`Edit ${p.title}`} onClick={() => editProblem(p)} />
      <IconButton icon={Trash2} label={`Remove ${p.title}`} onClick={() => toastUndo('Problem removed', remove('placement_problems', p.id))} />
    </li>
  );
}

/** Every problem, newest first, narrowed by whatever matters right now. */
export function ProblemLog({ i }: { i?: number }) {
  const diary = useDiary();
  const [level, setLevel] = useState<Problem['difficulty'] | null>(null);
  const [topic, setTopic] = useState<string | null>(null);
  const [state, setState] = useState<'all' | 'solved' | 'attempted' | 'due'>('all');
  const [limit, setLimit] = useState(12);
  const all = useMemo(() => rows<'placement_problems'>(diary.t.placement_problems).slice().sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.createdAt < b.createdAt ? 1 : -1)), [diary]);
  const list = all.filter((p) => (!level || p.difficulty === level) && (!topic || p.topicId === topic) && (state === 'all' || (state === 'due' ? p.revision === 'due' : p.status === state)));
  const used = [...new Set(all.map((p) => p.topicId))].map((id) => ({ id, label: diary.t.placement_topics[id]?.name ?? 'Removed topic' }));
  return (
    <Panel
      i={i}
      title="Problem log"
      note={all.length ? `${plural(all.filter((p) => p.status === 'solved').length, 'problem')} solved` : undefined}
      actions={
        <Button size="sm" variant="primary" icon={Plus} onClick={() => addProblem(topic)}>
          Log a problem
        </Button>
      }
    >
      {all.length ? (
        <>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <Segmented size="sm" value={state} onChange={setState} label="Which problems" options={[{ id: 'all', label: 'All' }, { id: 'solved', label: 'Solved' }, { id: 'attempted', label: 'Attempted' }, { id: 'due', label: 'To revise' }]} />
            <MaybeSelect size="sm" value={topic} onChange={setTopic} options={used} none="Any topic" label="Topic" className="!w-44" />
            <MaybeSelect size="sm" value={level} onChange={setLevel} options={LEVELS} none="Any difficulty" label="Difficulty" className="!w-36" />
          </div>
          {list.length ? (
            <ul className="divide-y">
              {list.slice(0, limit).map((p) => (
                <ProblemRow key={p.id} p={p} topic={diary.t.placement_topics[p.topicId]?.name} />
              ))}
            </ul>
          ) : (
            <p className="t-label py-4">Nothing matches those choices.</p>
          )}
          {list.length > limit && (
            <Button size="sm" variant="ghost" className="mt-2" onClick={() => setLimit((n) => n + 30)}>
              Show {Math.min(30, list.length - limit)} more
            </Button>
          )}
        </>
      ) : (
        <Empty small title="No problems yet" action={<Button size="sm" onClick={() => addProblem()}>Log the first one</Button>}>
          Each one you log, solved or only attempted, counts towards your topics, your streaks and your year.
        </Empty>
      )}
    </Panel>
  );
}
