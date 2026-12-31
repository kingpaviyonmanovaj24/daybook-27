import { Bell, CalendarPlus, HeartPulse, ListPlus, NotebookPen, Repeat, StickyNote, Target } from 'lucide-react';
import { useState } from 'react';
import { closeCapture, useCapture, type Kind } from './capture';
import { TaskForm } from './TaskForm';
import { EventForm, GoalForm, HabitForm, JournalQuick, NoteForm, ReminderForm } from './OtherForms';
import { ExerciseForm, MoodPicker, SleepForm, WaterAdd } from '../health/forms';
import { useToday } from '../../lib/clock';
import type { DateKey } from '../../lib/dates';
import { Dialog } from '../../ui/overlay';
import { Segmented } from '../../ui/forms';
import { cn } from '../../ui/cn';

const KINDS: { id: Kind; label: string; icon: typeof Bell; create: string; update: string }[] = [
  { id: 'task', label: 'Task', icon: ListPlus, create: 'New task', update: 'Edit task' },
  { id: 'reminder', label: 'Reminder', icon: Bell, create: 'New reminder', update: 'Edit reminder' },
  { id: 'journal', label: 'Journal', icon: NotebookPen, create: 'Write', update: 'Write' },
  { id: 'event', label: 'Event', icon: CalendarPlus, create: 'New event', update: 'Edit event' },
  { id: 'habit', label: 'Habit', icon: Repeat, create: 'New habit', update: 'Edit habit' },
  { id: 'goal', label: 'Goal', icon: Target, create: 'New goal', update: 'Edit goal' },
  { id: 'health', label: 'Health', icon: HeartPulse, create: 'Log health', update: 'Log health' },
  { id: 'note', label: 'Note', icon: StickyNote, create: 'New note', update: 'Edit note' },
];

/** One dialog for adding or editing anything, from anywhere. */
export function CaptureDialog() {
  const { open, kind, choosing, editing, preset } = useCapture();
  const meta = KINDS.find((k) => k.id === kind)!;
  return (
    <Dialog open={open} onOpenChange={(o) => !o && closeCapture()} title={choosing ? 'Add to your diary' : editing ? meta.update : meta.create} size="md" canClose={() => true}>
      {choosing && (
        <div role="tablist" aria-label="What to add" className="mb-6 grid grid-cols-4 gap-1.5 sm:grid-cols-8 sm:gap-1">
          {KINDS.map((k) => (
            <button
              key={k.id}
              type="button"
              role="tab"
              aria-selected={k.id === kind}
              onClick={() => useCapture.setState({ kind: k.id })}
              className={cn('flex flex-col items-center gap-1.5 rounded-well py-2.5 text-[0.78rem] transition', k.id === kind ? 'bg-accent text-on-accent' : 'text-ink-2 hover:bg-well hover:text-ink')}
            >
              <k.icon size={18} strokeWidth={1.7} aria-hidden />
              {k.label}
            </button>
          ))}
        </div>
      )}
      <div key={`${kind}-${editing?.id ?? 'new'}`}>
        {kind === 'task' && <TaskForm editing={editing as never} preset={preset} />}
        {kind === 'reminder' && <ReminderForm editing={editing as never} preset={preset} />}
        {kind === 'event' && <EventForm editing={editing as never} preset={preset} />}
        {kind === 'habit' && <HabitForm editing={editing as never} preset={preset} />}
        {kind === 'goal' && <GoalForm editing={editing as never} preset={preset} />}
        {kind === 'note' && <NoteForm preset={preset} />}
        {kind === 'journal' && <JournalQuick preset={preset} />}
        {kind === 'health' && <HealthQuick preset={preset} />}
      </div>
    </Dialog>
  );
}

function HealthQuick({ preset }: { preset: { date?: DateKey; what?: 'water' | 'sleep' | 'move' | 'mood' } }) {
  const today = useToday();
  const date = preset.date ?? today;
  const [what, setWhat] = useState(preset.what ?? 'water');
  return (
    <div>
      <Segmented
        value={what}
        onChange={setWhat}
        label="What to log"
        className="mb-5 w-full"
        options={[
          { id: 'water', label: 'Water' },
          { id: 'sleep', label: 'Sleep' },
          { id: 'move', label: 'Movement' },
          { id: 'mood', label: 'Mood' },
        ]}
      />
      {what === 'water' && <WaterAdd date={date} onAdded={closeCapture} />}
      {what === 'sleep' && <SleepForm date={date} onSaved={closeCapture} />}
      {what === 'move' && <ExerciseForm date={date} onSaved={closeCapture} />}
      {what === 'mood' && <MoodPicker date={date} />}
    </div>
  );
}
