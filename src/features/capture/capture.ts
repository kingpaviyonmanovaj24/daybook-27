import { create } from 'zustand';
import type { CalendarEvent, Goal, Habit, Reminder, Task } from '../../data/types';

export type Kind = 'task' | 'reminder' | 'journal' | 'habit' | 'goal' | 'event' | 'health' | 'note';
interface Subject {
  task: Task;
  reminder: Reminder;
  event: CalendarEvent;
  habit: Habit;
  goal: Goal;
}
interface State {
  open: boolean;
  kind: Kind;
  /** Opened from the add button, so the kind can still be changed. */
  choosing: boolean;
  /** An existing record to edit. */
  editing: Subject[keyof Subject] | null;
  /** Values to begin a new record with. */
  preset: Record<string, unknown>;
}
export const useCapture = create<State>()(() => ({ open: false, kind: 'task', choosing: true, editing: null, preset: {} }));

/** The add button and its shortcut: starts with a task, any kind can be chosen. */
export const openCapture = (kind: Kind = 'task', preset: Record<string, unknown> = {}) => useCapture.setState({ open: true, kind, choosing: true, editing: null, preset });
/** A new record of one kind, asked for from its own page. */
export const createNew = (kind: Kind, preset: Record<string, unknown> = {}) => useCapture.setState({ open: true, kind, choosing: false, editing: null, preset });
export const edit = <K extends keyof Subject>(kind: K, editing: Subject[K]) => useCapture.setState({ open: true, kind, choosing: false, editing, preset: {} });
export const closeCapture = () => useCapture.setState({ open: false });
