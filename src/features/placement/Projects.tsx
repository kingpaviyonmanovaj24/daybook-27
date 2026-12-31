import { BookOpen, Ellipsis, FolderGit2, Globe, GitFork, ListPlus, Pencil, Plus, Timer, Trash2 } from 'lucide-react';
import { cheer } from '../../lib/cheer';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Out, plural } from './parts';
import { Form, TitleInput } from '../capture/parts';
import { createNew } from '../capture/capture';
import { setLink } from '../focus/timer';
import { useDiary, type Diary } from '../../logic/diary';
import { projectDone, projectValue } from '../../logic/placement';
import { newId, patch, put, remove, rows, type Draft } from '../../data/store';
import { PROJECT_STATUS } from '../../data/constants';
import type { Project } from '../../data/types';
import { clock } from '../../lib/clock';
import { mediumDate } from '../../lib/dates';
import { webAddress } from '../../lib/web';
import { Button, IconButton } from '../../ui/button';
import { cn, step } from '../../ui/cn';
import { Bar, Empty, Fold, Tag } from '../../ui/display';
import { AddLine, DraftText, Field, InlineText, Input, Select, TagInput, Textarea, Tick } from '../../ui/forms';
import { ask, Dialog, Menu } from '../../ui/overlay';
import { toast, toastUndo } from '../../ui/toast';

const STATUS_TINT: Record<Project['status'], string> = { idea: 'stone', building: 'blue', testing: 'amber', live: 'sage', paused: 'stone' };

export function Projects() {
  const diary = useDiary();
  const [form, setForm] = useState<{ editing: Project | null } | null>(null);
  const projects = rows<'projects'>(diary.t.projects).slice().sort((a, b) => a.order - b.order);
  const known = [...new Set(projects.flatMap((p) => p.tech))];
  return (
    <>
      {projects.length ? (
        <div className="grid items-start gap-5 lg:grid-cols-2">
          {projects.map((p, i) => (
            <ProjectCard key={p.id} p={p} diary={diary} i={i} onEdit={() => setForm({ editing: p })} />
          ))}
          <button type="button" onClick={() => setForm({ editing: null })} className="glass rise flex min-h-28 items-center justify-center gap-2.5 text-ink-2 transition hover:text-ink hover:brightness-[1.03]" style={step(projects.length)}>
            <Plus size={18} aria-hidden /> Add a project
          </button>
        </div>
      ) : (
        <div className="glass rise">
          <Empty icon={FolderGit2} title="Projects tell your story best" action={<Button variant="primary" icon={Plus} onClick={() => setForm({ editing: null })}>Add a project</Button>}>
            Start with the problem it solves. Break the work into steps and the progress takes care of itself.
          </Empty>
        </div>
      )}
      <Dialog open={!!form} onOpenChange={(o) => !o && setForm(null)} title={form?.editing ? 'Edit project' : 'New project'} size="lg">
        {form && <ProjectForm key={form.editing?.id ?? 'new'} editing={form.editing} known={known} onClose={() => setForm(null)} />}
      </Dialog>
    </>
  );
}

function ProjectCard({ p, diary, i, onEdit }: { p: Project; diary: Diary; i: number; onEdit: () => void }) {
  const go = useNavigate();
  const value = projectValue(p);
  const tasks = rows<'tasks'>(diary.t.tasks).filter((t) => t.projectId === p.id && !t.done);
  const steps = (next: Project['steps']) => {
    const done = projectDone({ ...p, steps: next });
    patch('projects', p.id, { steps: next, completedOn: done ? (p.completedOn ?? clock().today) : null });
    if (done && !projectDone(p)) toast(`${p.name} is finished`, { kind: 'milestone', detail: 'Every step is done.' });
  };
  const drop = async () => {
    if (await ask({ title: `Delete \u201c${p.name}\u201d?`, body: 'Its steps and notes go too. Linked tasks stay.', confirm: 'Delete', danger: true })) toastUndo('Project deleted', remove('projects', p.id));
  };
  return (
    <article className="glass rise p-5 sm:p-6" style={step(i)}>
      <header className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="font-serif text-[1.28rem] leading-snug font-medium">{p.name}</h2>
          {p.completedOn && <p className="t-note">Finished {mediumDate(p.completedOn)}</p>}
        </div>
        <Select size="sm" value={p.status} onChange={(status) => patch('projects', p.id, { status })} options={PROJECT_STATUS.map((s) => ({ ...s, tint: STATUS_TINT[s.id] }))} label={`Status of ${p.name}`} className="!w-32" />
        <Menu
          trigger={<IconButton icon={Ellipsis} label={`More for ${p.name}`} tip={false} />}
          items={[
            { label: 'Edit project', icon: Pencil, onSelect: onEdit },
            { label: 'Plan a task', icon: ListPlus, onSelect: () => createNew('task', { projectId: p.id, category: 'projects' }) },
            {
              label: 'Focus on it', icon: Timer,
              onSelect: () => {
                setLink({ type: 'project', id: p.id, label: p.name });
                go('/focus/timer');
              },
            },
            { label: 'Delete', icon: Trash2, danger: true, divider: true, onSelect: () => void drop() },
          ]}
        />
      </header>
      {p.problem && <p className="mt-2 leading-relaxed text-ink-2">{p.problem}</p>}
      {p.tech.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Technology">
          {p.tech.map((t) => (
            <li key={t}>
              <Tag>{t}</Tag>
            </li>
          ))}
        </ul>
      )}
      {(p.github || p.live) && (
        <p className="mt-4 flex flex-wrap gap-x-5 gap-y-1.5 text-[0.92rem]">
          {p.github && <Out url={p.github} icon={GitFork}>Code</Out>}
          {p.live && <Out url={p.live} icon={Globe}>Live</Out>}
        </p>
      )}
      <div className="mt-5 flex items-center gap-3">
        <Bar value={value} label={`${p.name} progress`} className="flex-1" />
        <span className="t-figure text-[0.88rem]">{Math.round(value * 100)}%</span>
      </div>
      <p className="t-note mt-1.5">
        {p.steps.length ? `${p.steps.filter((s) => s.done).length} of ${p.steps.length} steps` : 'Add steps to measure it'}
        {tasks.length > 0 && `, ${plural(tasks.length, 'task')} open`}
      </p>
      <ul className="mt-3">
        {p.steps.map((s) => (
          <li key={s.id} className="group flex items-start gap-3 py-1">
            <span className="mt-0.5">
              <Tick square size={18} checked={s.done} label={`${s.done ? 'Reopen' : 'Finish'} ${s.text}`} onChange={(done) => (steps(p.steps.map((x) => (x.id === s.id ? { ...x, done } : x))), done && cheer('task', s.text, undefined, true))} />
            </span>
            <InlineText saved={s.text} label="Step" onSave={(text) => patch('projects', p.id, { steps: p.steps.map((x) => (x.id === s.id ? { ...x, text } : x)) })} className={cn('min-w-0 flex-1 text-[0.94rem]', s.done && 'text-ink-3 line-through')} />
            <button
              type="button"
              aria-label={`Remove step ${s.text}`}
              onClick={() => {
                steps(p.steps.filter((x) => x.id !== s.id));
                toastUndo('Step removed', () => void patch('projects', p.id, { steps: p.steps, completedOn: p.completedOn }));
              }}
              className="grid size-6 place-items-center rounded-md text-ink-3 hover:text-danger lg:opacity-0 lg:group-focus-within:opacity-100 lg:group-hover:opacity-100"
            >
              <Trash2 size={13} strokeWidth={1.7} />
            </button>
          </li>
        ))}
      </ul>
      <AddLine placeholder="Add a step" onAdd={(text) => steps([...p.steps, { id: newId(), text, done: false }])} className="text-[0.92rem]" />
      <div className="mt-3 border-t pt-2">
        <Fold
          summary={
            <span className="flex items-center gap-2">
              <BookOpen size={14} aria-hidden /> Documentation
            </span>
          }
          open={false}
        >
          <DraftText bare minRows={4} saved={p.docs} onSave={(docs) => patch('projects', p.id, { docs })} placeholder="Architecture, setup, decisions and why you made them" aria-label={`Documentation of ${p.name}`} className="pt-1 leading-relaxed" />
        </Fold>
      </div>
    </article>
  );
}

function ProjectForm({ editing, known, onClose }: { editing: Project | null; known: string[]; onClose: () => void }) {
  const [p, set] = useState<Draft<'projects'>>(() => editing ?? { name: '', problem: '', tech: [], status: 'building', github: '', live: '', docs: '', steps: [], completedOn: null, order: Date.now() });
  const [tried, setTried] = useState(false);
  const change = (c: Partial<Draft<'projects'>>) => set((s) => ({ ...s, ...c }));
  const wrong = (url: string) => (tried && url.trim() && !webAddress(url) ? 'That does not look like a web address.' : null);
  const save = () => {
    setTried(true);
    if (!p.name.trim() || (p.github.trim() && !webAddress(p.github)) || (p.live.trim() && !webAddress(p.live))) return;
    put('projects', { ...p, name: p.name.trim(), github: webAddress(p.github) ?? '', live: webAddress(p.live) ?? '' });
    toast(editing ? 'Project updated' : `${p.name.trim()} added`, { kind: 'done' });
    onClose();
  };
  return (
    <Form onSubmit={save} onCancel={onClose} submit={editing ? 'Save changes' : 'Add project'}>
      <TitleInput value={p.name} onChange={(name) => change({ name })} label="Project" placeholder="What is it called?" error={tried && !p.name.trim() ? 'Give the project a name.' : null} />
      <Field label="The problem it solves">
        <Textarea value={p.problem} onChange={(e) => change({ problem: e.target.value })} placeholder="Who has this problem, and what changes for them?" />
      </Field>
      <div className="grid gap-4 sm:grid-cols-[1.6fr_1fr]">
        <Field label="Technology" group>
          <TagInput value={p.tech} onChange={(tech) => change({ tech })} suggestions={known} label="Technology" placeholder="React, FastAPI" />
        </Field>
        <Field label="Status" group>
          <Select value={p.status} onChange={(status) => change({ status })} options={PROJECT_STATUS} label="Status" />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="GitHub" optional error={wrong(p.github)}>
          <Input value={p.github} inputMode="url" maxLength={390} placeholder="github.com/you/project" onChange={(e) => change({ github: e.target.value })} />
        </Field>
        <Field label="Live address" optional error={wrong(p.live)}>
          <Input value={p.live} inputMode="url" maxLength={390} placeholder="https://" onChange={(e) => change({ live: e.target.value })} />
        </Field>
      </div>
      {!editing && (
        <Field label="Documentation" optional>
          <Textarea value={p.docs} onChange={(e) => change({ docs: e.target.value })} placeholder="Architecture, setup, decisions" />
        </Field>
      )}
    </Form>
  );
}
