import { useMemo, useState } from 'react';
import { closeCapture } from './capture';
import { Form, REMIND, TitleInput, type RemindId } from './parts';
import { blankTask, deleteTask, replanned } from '../../logic/actions';
import { readDiary, useDiary } from '../../logic/diary';
import { milestonesOf } from '../../logic/goals';
import { put, removeAll, rows, data, write, type Draft } from '../../data/store';
import { CATEGORIES, PRIORITIES } from '../../data/constants';
import { useToday } from '../../lib/clock';
import { mediumDate, inWords, toMinutes, type DateKey } from '../../lib/dates';
import type { Goal, Project, Task } from '../../data/types';
import { DateField, RepeatField } from '../../ui/dates';
import { Field, MaybeSelect, Segmented, Select, Textarea, TimeInput } from '../../ui/forms';
import { Fold } from '../../ui/display';
import { ask } from '../../ui/overlay';
import { toast, toastUndo } from '../../ui/toast';

export function TaskForm({ editing, preset }: { editing: Task | null; preset: Partial<Task> }) {
  const today = useToday();
  const diary = useDiary();
  const [t, set] = useState<Draft<'tasks'>>(() => (editing ? { ...editing } : blankTask(today, preset)));
  const [tried, setTried] = useState(false);
  const change = (c: Partial<Draft<'tasks'>>) => set((s) => ({ ...s, ...c }));
  const goals = useMemo(() => rows<'goals'>(diary.t.goals).filter((g: Goal) => g.status === 'active' || g.id === t.goalId).map((g) => ({ id: g.id, label: g.title })), [diary, t.goalId]);
  const milestones = t.goalId ? milestonesOf(diary, t.goalId).map((m) => ({ id: m.id, label: m.title })) : [];
  const projects = rows<'projects'>(diary.t.projects).map((p: Project) => ({ id: p.id, label: p.name }));

  const titleError = tried && !t.title.trim() ? 'Give the task a name.' : null;
  const timeError = t.start && t.end && toMinutes(t.end) <= toMinutes(t.start) ? 'The end has to come after the start.' : null;
  const more = !!(t.repeat || t.remind !== null || t.goalId || t.projectId || t.description || t.notes);

  const save = () => {
    setTried(true);
    if (!t.title.trim() || timeError) return;
    const clean: Draft<'tasks'> = { ...t, title: t.title.trim(), end: t.start ? t.end : null };
    // a repeating task keeps its ticks per day, never on itself
    if (clean.repeat) Object.assign(clean, { done: false, completedAt: null });
    // another day on an existing task is a move, and the old day remembers it
    if (editing && !clean.repeat && !editing.repeat && clean.date !== editing.date) write([{ table: 'tasks', put: [replanned(editing, clean.date, clean)] }]);
    else put('tasks', clean);
    if (editing?.repeat && !clean.repeat) {
      const ids = rows<'task_occurrences'>(data().task_occurrences).filter((o) => o.taskId === editing.id).map((o) => o.id);
      if (ids.length) removeAll([{ table: 'task_occurrences', ids }]);
    }
    closeCapture();
    if (!editing) toast(t.date === today ? 'Added to today' : `Added for ${inWords(t.date, today)}`, { kind: 'done', detail: t.date === today ? undefined : mediumDate(t.date) });
    else toast('Task updated', { kind: 'done' });
  };
  const drop = async () => {
    if (!editing) return;
    if (!(await ask({ title: editing.repeat ? 'Delete this repeating task?' : 'Delete this task?', body: editing.repeat ? 'Every day of it goes, including the ones already done.' : editing.title, confirm: 'Delete', danger: true }))) return;
    const item = readDiary().tasksOn(editing.date).find((x) => x.task.id === editing.id) ?? { key: editing.id, task: editing, date: editing.date, done: editing.done, completedAt: null, skipped: false, repeats: !!editing.repeat };
    const undo = deleteTask(item, 'all');
    closeCapture();
    toastUndo('Task deleted', undo);
  };

  return (
    <Form onSubmit={save} submit={editing ? 'Save changes' : 'Add task'} onDelete={editing ? drop : undefined}>
      <TitleInput value={t.title} onChange={(title) => change({ title })} label="Task" placeholder="What needs doing?" error={titleError} />
      <div className="grid gap-4 sm:grid-cols-[1.35fr_1fr_1fr]">
        <Field label="Day" group>
          <DateField value={t.date} onChange={(d) => d && change({ date: d as DateKey })} label="Day" />
        </Field>
        <Field label="Starts" optional>
          <TimeInput value={t.start} onChange={(start) => change({ start })} />
        </Field>
        <Field label="Ends" optional error={timeError}>
          <TimeInput value={t.end} disabled={!t.start} onChange={(end) => change({ end })} />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-[1.35fr_1fr]">
        <Field label="Priority" group>
          <Segmented value={t.priority} onChange={(priority) => change({ priority })} options={PRIORITIES} label="Priority" className="w-full" size="md" />
        </Field>
        <Field label="Category" group>
          <Select value={t.category} onChange={(category) => change({ category })} options={CATEGORIES} label="Category" />
        </Field>
      </div>
      <Fold summary="Repeat, reminder, goal and notes" open={more}>
        <div className="space-y-5 pt-2">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Repeat" group>
              <RepeatField value={t.repeat} start={t.date} onChange={(repeat) => change({ repeat })} />
            </Field>
            <Field label="Remind me" group hint={t.remind !== null && !t.start ? 'No start time, so this counts from 9:00 AM.' : undefined}>
              <MaybeSelect<RemindId> value={t.remind === null ? null : (String(t.remind) as RemindId)} onChange={(v) => change({ remind: v === null ? null : Number(v) })} options={REMIND} none="No reminder" label="Reminder" />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Part of a goal" group hint={goals.length ? 'Finishing this moves the goal, and your year, forward.' : 'You have no goals yet.'}>
              <MaybeSelect value={t.goalId} onChange={(goalId) => change({ goalId, milestoneId: null })} options={goals} none="No goal" label="Goal" />
            </Field>
            {milestones.length > 0 ? (
              <Field label="Towards a milestone" group>
                <MaybeSelect value={t.milestoneId} onChange={(milestoneId) => change({ milestoneId })} options={milestones} none="The goal as a whole" label="Milestone" />
              </Field>
            ) : projects.length > 0 ? (
              <Field label="Project" group>
                <MaybeSelect value={t.projectId} onChange={(projectId) => change({ projectId })} options={projects} none="No project" label="Project" />
              </Field>
            ) : null}
          </div>
          <Field label="Description" optional>
            <Textarea value={t.description} onChange={(e) => change({ description: e.target.value })} placeholder="What does finished look like?" />
          </Field>
          <Field label="Notes" optional>
            <Textarea value={t.notes} onChange={(e) => change({ notes: e.target.value })} placeholder="Links, references, things to remember" />
          </Field>
        </div>
      </Fold>
      {editing?.repeat && <p className="t-note">Changes apply to every day of this repeating task.</p>}
    </Form>
  );
}
