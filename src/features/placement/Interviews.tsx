import { ChevronRight, MessagesSquare, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { plural } from './parts';
import { Form } from '../capture/parts';
import { useDiary, type Diary } from '../../logic/diary';
import { mockAverage } from '../../logic/placement';
import { build, patch, put, remove, rows, write, type Draft } from '../../data/store';
import { MOCK_KINDS, RATINGS } from '../../data/constants';
import type { MockInterview, Question } from '../../data/types';
import { useToday } from '../../lib/clock';
import { mediumDate } from '../../lib/dates';
import { Button, IconButton } from '../../ui/button';
import { Multiples } from '../../ui/charts';
import { cn } from '../../ui/cn';
import { DateField } from '../../ui/dates';
import { Empty, Panel, Tag } from '../../ui/display';
import { AddLine, DraftText, Field, InlineText, Input, Rating, Segmented, Select, TagInput, Textarea } from '../../ui/forms';
import { Dialog } from '../../ui/overlay';
import { toast, toastUndo } from '../../ui/toast';

const STATUS: { id: Question['status']; label: string; tint: string }[] = [
  { id: 'to-prepare', label: 'To prepare', tint: 'stone' },
  { id: 'drafted', label: 'Drafted', tint: 'amber' },
  { id: 'ready', label: 'Ready', tint: 'sage' },
];
const HR = [
  'Tell me about yourself.',
  'Why do you want to work here?',
  'What are your strengths, and one weakness you are working on?',
  'Tell me about a project you are proud of.',
  'Describe a time you disagreed with a teammate.',
  'Tell me about a failure and what it changed.',
  'Where do you see yourself in five years?',
  'How do you handle pressure and deadlines?',
  'Why should we hire you?',
  'Do you have any questions for us?',
];
const HR_TOPIC = 'General';

export function Interviews() {
  const diary = useDiary();
  const [form, setForm] = useState<{ editing: MockInterview | null } | null>(null);
  const mocks = rows<'mock_interviews'>(diary.t.mock_interviews).slice().sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.createdAt < b.createdAt ? 1 : -1));
  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] [&>*]:min-w-0">
      <Questions diary={diary} />
      <div className="grid gap-5">
        <Panel
          i={2}
          title="Mock interviews"
          note={mocks.length ? `${plural(mocks.length, 'mock')}, latest ${mockAverage(mocks[0]!).toFixed(1)} of 5` : undefined}
          actions={
            <Button size="sm" variant="primary" icon={Plus} onClick={() => setForm({ editing: null })}>
              Record one
            </Button>
          }
        >
          {mocks.length ? (
            <ul className="-my-2 divide-y">
              {mocks.map((m) => (
                <Mock key={m.id} m={m} onEdit={() => setForm({ editing: m })} />
              ))}
            </ul>
          ) : (
            <Empty small icon={MessagesSquare} title="Practise out loud">
              With a friend, a senior or a mirror. Write down how it went and the pattern appears after two or three.
            </Empty>
          )}
        </Panel>
        {mocks.length > 1 && (
          <Panel i={3}>
            <Multiples
              title="How mocks are going"
              explains="Your own ratings from 1 to 5, one point per mock interview, oldest first. The number is the latest."
              first="Mock"
              data={mocks.slice().reverse().map((m) => ({ label: mediumDate(m.date).split(', ')[1]!, full: `${mediumDate(m.date)}, ${MOCK_KINDS.find((k) => k.id === m.kind)!.label}`, values: { ...m.ratings } }))}
              series={RATINGS.map((r) => ({ key: r.id, label: r.label, tint: 'clay' }))}
              tint="clay"
              ticks={[1, 3, 5]}
            />
          </Panel>
        )}
        {mocks.length > 0 && <Improve mocks={mocks} />}
      </div>
      <Dialog open={!!form} onOpenChange={(o) => !o && setForm(null)} title={form?.editing ? 'Edit mock interview' : 'Record a mock interview'} size="md">
        {form && <MockForm key={form.editing?.id ?? 'new'} editing={form.editing} known={[...new Set(mocks.flatMap((m) => m.weakAreas))]} onClose={() => setForm(null)} />}
      </Dialog>
    </div>
  );
}

function Questions({ diary }: { diary: Diary }) {
  const [kind, setKind] = useState<Question['kind']>('technical');
  const [status, setStatus] = useState<Question['status'] | 'all'>('all');
  const [open, setOpen] = useState<string | null>(null);
  const all = rows<'interview_questions'>(diary.t.interview_questions).filter((q) => q.kind === kind);
  const list = all.filter((q) => status === 'all' || q.status === status).sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1));
  const ready = all.filter((q) => q.status === 'ready').length;
  const blank = (question: string): Draft<'interview_questions'> => ({ kind, topic: kind === 'hr' ? HR_TOPIC : '', question, answer: '', status: 'to-prepare' });
  const starters = HR.filter((h) => !all.some((q) => q.question === h));
  return (
    <Panel
      i={1}
      title="Questions and answers"
      note={all.length ? `${ready} of ${all.length} ready` : 'Write the answer once, say it many times.'}
      actions={<Segmented size="sm" value={kind} onChange={setKind} label="Kind of question" options={[{ id: 'technical', label: 'Technical' }, { id: 'hr', label: 'HR' }]} />}
    >
      {all.length > 0 && (
        <Segmented size="sm" value={status} onChange={setStatus} label="Which questions" className="mb-2" options={[{ id: 'all', label: 'All' }, ...STATUS]} />
      )}
      <ul className="divide-y">
        {list.map((q) => {
          const on = open === q.id;
          return (
            <li key={q.id} className="py-1">
              <div className="flex items-start gap-3 py-2">
                <button type="button" aria-expanded={on} onClick={() => setOpen(on ? null : q.id)} className="flex min-w-0 flex-1 items-start gap-2.5 rounded-md text-left">
                  <ChevronRight size={15} className={cn('mt-1 shrink-0 text-ink-3 transition-transform', on && 'rotate-90')} aria-hidden />
                  <span className="min-w-0">
                    {q.question}
                    {q.topic && q.topic !== HR_TOPIC && <span className="t-note block">{q.topic}</span>}
                  </span>
                </button>
                <Tag tint={STATUS.find((s) => s.id === q.status)!.tint}>{STATUS.find((s) => s.id === q.status)!.label}</Tag>
              </div>
              {on && (
                <div className="space-y-3 pb-4 pl-6.5">
                  <InlineText saved={q.question} label="Question" onSave={(question) => patch('interview_questions', q.id, { question })} className="font-serif text-[1.05rem]" />
                  <DraftText minRows={5} saved={q.answer} onSave={(answer) => patch('interview_questions', q.id, { answer, status: q.status === 'to-prepare' && answer.trim() ? 'drafted' : q.status })} placeholder={kind === 'hr' ? 'Situation, what you did, what came of it' : 'The idea first, then the detail, then an example'} aria-label="Your answer" className="leading-relaxed" />
                  <div className="flex flex-wrap items-center gap-2">
                    <Segmented size="sm" value={q.status} onChange={(s) => patch('interview_questions', q.id, { status: s })} label="Status" options={STATUS} />
                    {kind === 'technical' && <Input value={q.topic} maxLength={80} placeholder="Topic" aria-label="Topic" onChange={(e) => patch('interview_questions', q.id, { topic: e.target.value })} className="!h-9 !w-40" />}
                    <IconButton icon={Trash2} label="Delete this question" className="ml-auto" onClick={() => toastUndo('Question deleted', remove('interview_questions', q.id))} />
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {all.length > 0 && !list.length && <p className="t-label py-4">None with that status.</p>}
      <AddLine placeholder={kind === 'hr' ? 'Add an HR question' : 'Add a technical question'} onAdd={(q) => setOpen(put('interview_questions', blank(q)).id)} className={cn(all.length > 0 && 'mt-1 border-t pt-3')} />
      {kind === 'hr' && starters.length > 3 && (
        <Button
          size="sm"
          className="mt-3"
          onClick={() => {
            const added = starters.map((h) => build('interview_questions', blank(h)));
            write([{ table: 'interview_questions', put: added }]);
            toastUndo(`${plural(added.length, 'question')} added`, () => write([{ table: 'interview_questions', remove: added.map((a) => a.id) }]));
          }}
        >
          Add {starters.length} common HR questions
        </Button>
      )}
    </Panel>
  );
}

function Mock({ m, onEdit }: { m: MockInterview; onEdit: () => void }) {
  return (
    <li className="py-3">
      <div className="flex items-start gap-3">
        <span className="t-figure mt-0.5 w-10 shrink-0 text-[1.25rem] leading-tight">{mockAverage(m).toFixed(1)}</span>
        <div className="min-w-0 flex-1">
          <p>
            {MOCK_KINDS.find((k) => k.id === m.kind)!.label}
            {m.withWhom && <span className="text-ink-2"> with {m.withWhom}</span>}
          </p>
          <p className="t-note">{mediumDate(m.date)}</p>
          {m.feedback && <p className="t-label mt-1.5 leading-relaxed whitespace-pre-line">{m.feedback}</p>}
          {m.weakAreas.length > 0 && (
            <p className="mt-2 flex flex-wrap gap-1.5">
              {m.weakAreas.map((w) => (
                <Tag key={w} tint="clay">
                  {w}
                </Tag>
              ))}
            </p>
          )}
        </div>
        <IconButton icon={Pencil} label={`Edit the mock of ${mediumDate(m.date)}`} onClick={onEdit} />
        <IconButton icon={Trash2} label={`Remove the mock of ${mediumDate(m.date)}`} onClick={() => toastUndo('Mock interview removed', remove('mock_interviews', m.id))} />
      </div>
    </li>
  );
}

function Improve({ mocks }: { mocks: MockInterview[] }) {
  const counts = new Map<string, number>();
  for (const m of mocks) for (const w of m.weakAreas) counts.set(w, (counts.get(w) ?? 0) + 1);
  const weak = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 6);
  const plan = mocks.find((m) => m.plan.trim());
  return (
    <Panel i={4} title="What to work on">
      {weak.length ? (
        <ul className="space-y-1.5">
          {weak.map(([area, n]) => (
            <li key={area} className="flex items-baseline justify-between gap-4">
              <span>{area}</span>
              <span className="t-note">{n === 1 ? 'came up once' : `came up ${n} times`}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="t-label">Name the weak spots after each mock and the ones that repeat will rise to the top here.</p>
      )}
      {plan && (
        <div className="mt-4 border-t pt-4">
          <p className="t-label">Plan from {mediumDate(plan.date)}</p>
          <DraftText key={plan.id} bare minRows={2} saved={plan.plan} onSave={(text) => patch('mock_interviews', plan.id, { plan: text })} aria-label="Improvement plan" className="mt-1 font-serif text-[1.05rem] leading-relaxed" />
        </div>
      )}
    </Panel>
  );
}

function MockForm({ editing, known, onClose }: { editing: MockInterview | null; known: string[]; onClose: () => void }) {
  const today = useToday();
  const [m, set] = useState<Draft<'mock_interviews'>>(() => editing ?? { date: today, kind: 'technical', withWhom: '', ratings: { knowledge: 0, problemSolving: 0, communication: 0, confidence: 0 }, feedback: '', weakAreas: [], plan: '' });
  const change = (c: Partial<Draft<'mock_interviews'>>) => set((s) => ({ ...s, ...c }));
  const rated = RATINGS.every((r) => m.ratings[r.id] > 0);
  const save = () => {
    put('mock_interviews', { ...m, withWhom: m.withWhom.trim() });
    toast(editing ? 'Mock interview updated' : 'Mock interview recorded', { kind: 'done' });
    onClose();
  };
  return (
    <Form onSubmit={save} onCancel={onClose} submit={editing ? 'Save changes' : 'Save'} disabled={!rated} extra={!rated && <span className="t-note">Rate all four to save it.</span>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Day" group>
          <DateField value={m.date} max={today} onChange={(d) => d && change({ date: d })} label="Day" quick={false} />
        </Field>
        <Field label="Kind" group>
          <Select value={m.kind} onChange={(kind) => change({ kind })} options={MOCK_KINDS} label="Kind of interview" />
        </Field>
      </div>
      <Field label="With" optional>
        <Input value={m.withWhom} maxLength={120} onChange={(e) => change({ withWhom: e.target.value })} placeholder="A friend, a senior, a platform" />
      </Field>
      <div className="divide-y rounded-well border px-4">
        {RATINGS.map((r) => (
          <div key={r.id} className="flex items-center justify-between gap-4 py-1.5">
            <span className="text-[0.92rem]">{r.label}</span>
            <Rating value={m.ratings[r.id]} onChange={(n) => set((x) => ({ ...x, ratings: { ...x.ratings, [r.id]: n } }))} label={r.label} />
          </div>
        ))}
      </div>
      <Field label="Feedback" optional>
        <Textarea value={m.feedback} minRows={3} onChange={(e) => change({ feedback: e.target.value })} placeholder="What went well, what did not" />
      </Field>
      <Field label="Weak areas" group optional>
        <TagInput value={m.weakAreas} onChange={(weakAreas) => change({ weakAreas })} suggestions={known} label="Weak areas" placeholder="Graphs, explaining trade-offs" />
      </Field>
      <Field label="Plan to improve" optional>
        <Textarea value={m.plan} onChange={(e) => change({ plan: e.target.value })} placeholder="What will you do before the next one?" />
      </Field>
    </Form>
  );
}
