/** A small bell rung when something is really finished. Actions ring it; the climber, the glass and the message listen. */
import { create } from 'zustand';

export type CheerKind = 'task' | 'study' | 'habit' | 'focus' | 'water' | 'day' | 'milestone' | 'goal' | 'summit';
/** Later ones matter more. When several things happen together, only the greatest is celebrated. */
export const CHEER_RANK: readonly CheerKind[] = ['task', 'study', 'habit', 'focus', 'water', 'milestone', 'day', 'goal', 'summit'];
export interface Cheer {
  kind: CheerKind;
  /** What was finished. */
  title?: string;
  /** A second line under the message. */
  detail?: string;
  /** One line of a longer checklist. Nice, but not worth leaving the page for unless it moves the climber. */
  part?: boolean;
}
export const useCheer = create<{ n: number; last: Cheer | null }>()(() => ({ n: 0, last: null }));
export const cheer = (kind: CheerKind, title?: string, detail?: string, part?: boolean) => useCheer.setState((s) => ({ n: s.n + 1, last: { kind, title, detail, part } }));

/** Hears each cheer once, from now on. Nothing that happened before is played again. */
export const onCheer = (hear: (c: Cheer) => void) => useCheer.subscribe((s, was) => s.n !== was.n && s.last && hear(s.last));
