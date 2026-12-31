/** The focus timer. Lives outside any page, counts from the clock rather than by ticking, and survives a reload. */
import { create } from 'zustand';
import { chime, notify, primeAudio } from '../../lib/alerts';
import { clock, instant, local, onTick } from '../../lib/clock';
import { cheer } from '../../lib/cheer';
import { isLeader } from '../../lib/leader';
import { stamp } from '../../lib/dates';
import { data, settings } from '../../data/store';
import { logFocus } from '../../logic/actions';
import { duration } from '../../lib/dates';
import { toast } from '../../ui/toast';
import type { FocusSession } from '../../data/types';

export type Mode = FocusSession['mode'];
export const MODE_LABEL: Record<Mode, string> = { focus: 'Focus', short: 'Short break', long: 'Long break' };
export interface LinkTo {
  type: FocusSession['linkType'];
  id: string | null;
  label: string;
}
interface Timer {
  mode: Mode;
  status: 'idle' | 'running' | 'paused';
  /** Length of this session in milliseconds. */
  length: number;
  /** Milliseconds left while idle or paused. */
  left: number;
  /** When it will finish, by the device clock, while running. */
  endsAt: number | null;
  startedAt: string | null;
  date: string | null;
  /** Focus sessions finished in this round. */
  round: number;
  link: LinkTo;
}
const KEY = 'daybook:timer';
const NONE: LinkTo = { type: 'none', id: null, label: '' };
const lengthOf = (mode: Mode) => settings().pomodoro[mode] * 60_000;
const fresh = (mode: Mode, round = 0, link = NONE): Timer => ({ mode, status: 'idle', length: lengthOf(mode), left: lengthOf(mode), endsAt: null, startedAt: null, date: null, round, link });

export const useTimer = create<Timer>()(() => ({ ...fresh('focus') }));
const set = (t: Partial<Timer>) => {
  useTimer.setState(t);
  try {
    localStorage.setItem(KEY, JSON.stringify(useTimer.getState()));
  } catch {
    /* it simply will not survive a reload */
  }
};
export const leftOf = (t: Timer) => (t.status === 'running' && t.endsAt ? Math.max(0, t.endsAt - Date.now()) : t.left);
const here = () => {
  const z = local(instant());
  return stamp(z.key, z.time);
};

export function startTimer() {
  const t = useTimer.getState();
  primeAudio();
  set({ status: 'running', endsAt: Date.now() + t.left, startedAt: t.startedAt ?? here(), date: t.date ?? clock().today });
}
export function pauseTimer() {
  const t = useTimer.getState();
  if (t.status === 'running') set({ status: 'paused', left: leftOf(t), endsAt: null });
}
export const setMode = (mode: Mode) => set(fresh(mode, useTimer.getState().round, useTimer.getState().link));
export const setLink = (link: LinkTo) => set({ link });
/** Picks up changed lengths when nothing is under way. */
export function refreshLength() {
  const t = useTimer.getState();
  if (t.status === 'idle') set({ length: lengthOf(t.mode), left: lengthOf(t.mode) });
}
export const elapsedMinutes = () => {
  const t = useTimer.getState();
  return (t.length - leftOf(t)) / 60_000;
};
/** Ends early. Focused minutes can be kept or let go. */
export function resetTimer(keep: boolean) {
  const t = useTimer.getState();
  const minutes = elapsedMinutes();
  if (keep && t.mode === 'focus' && minutes >= 1 && t.startedAt) save(t, Math.round(minutes), false);
  set(fresh(t.mode, t.round, t.link));
}

function save(t: Timer, minutes: number, complete: boolean) {
  logFocus({
    // the same session saved from two tabs is still one session
    id: `focus:${t.startedAt}:${t.length}`, date: t.date ?? clock().today, startedAt: t.startedAt!, endedAt: here(), mode: t.mode, planned: t.length / 60_000, minutes, complete, linkType: t.link.type, linkId: t.link.id, label: t.link.label,
  });
}

function finish(late: boolean) {
  const t = useTimer.getState();
  const s = settings();
  save(t, t.length / 60_000, true);
  const focus = t.mode === 'focus';
  const round = focus ? t.round + 1 : t.round;
  const next: Mode = focus ? (round % s.pomodoro.cycle === 0 ? 'long' : 'short') : 'focus';
  set(fresh(next, next === 'focus' && t.mode === 'long' ? 0 : round, t.link));
  const text = focus ? `${duration(t.length / 60_000)} of focus, done` : 'Break over';
  const detail = late ? 'It finished while DAYBOOK was closed.' : focus ? (next === 'long' ? `Take ${s.pomodoro.long} minutes. You have earned them.` : `Take ${s.pomodoro.short} minutes away from the screen.`) : 'Ready when you are.';
  if (focus && !late) cheer('focus', t.link.label, `${duration(t.length / 60_000)} ${t.link.label ? `on ${t.link.label}` : 'of focus'}. ${detail}`);
  else toast(text, { kind: 'done', detail, life: 7000 });
  if (!late) {
    chime('done');
    void notify(text, detail, 'daybook-focus');
    if (s.pomodoro.autoBreak) startTimer();
  }
}

export function openTimer() {
  try {
    const raw = localStorage.getItem(KEY);
    const saved = raw ? (JSON.parse(raw) as Timer) : null;
    if (saved && typeof saved.length === 'number' && saved.link) useTimer.setState(saved);
    else useTimer.setState(fresh('focus'));
  } catch {
    useTimer.setState(fresh('focus'));
  }
  refreshLength();
  const link = useTimer.getState().link;
  if (link.type === 'task' && link.id && !data().tasks[link.id]) setLink(NONE);
  const t = useTimer.getState();
  if (t.status === 'running' && t.endsAt && t.endsAt < Date.now() - 3000) finish(true);
  addEventListener('storage', (e) => {
    if (e.key === KEY && e.newValue) useTimer.setState(JSON.parse(e.newValue) as Timer);
  });
  onTick(() => {
    const now = useTimer.getState();
    if (now.status === 'running' && now.endsAt && Date.now() >= now.endsAt && isLeader()) finish(false);
  });
}

/* ---- stopwatch ---------------------------------------------------------- */

interface Watch {
  status: 'idle' | 'running' | 'paused';
  /** Time gathered before the current run. */
  gathered: number;
  since: number | null;
  startedAt: string | null;
  /** Total time at the end of each lap. */
  laps: number[];
}
const WATCH = 'daybook:stopwatch';
const zero: Watch = { status: 'idle', gathered: 0, since: null, startedAt: null, laps: [] };
export const useWatch = create<Watch>()(() => {
  try {
    return (JSON.parse(localStorage.getItem(WATCH) ?? 'null') as Watch | null) ?? zero;
  } catch {
    return zero;
  }
});
const setWatch = (w: Partial<Watch>) => {
  useWatch.setState(w);
  try {
    localStorage.setItem(WATCH, JSON.stringify(useWatch.getState()));
  } catch {
    /* not kept across reloads */
  }
};
export const watchTime = (w: Watch) => w.gathered + (w.since ? Date.now() - w.since : 0);
export const startWatch = () => setWatch({ status: 'running', since: Date.now(), startedAt: useWatch.getState().startedAt ?? here() });
export const pauseWatch = () => setWatch({ status: 'paused', gathered: watchTime(useWatch.getState()), since: null });
export const lapWatch = () => setWatch({ laps: [...useWatch.getState().laps, watchTime(useWatch.getState())] });
export const resetWatch = () => setWatch(zero);

/** mm:ss, or h:mm:ss past an hour. Rounds up so a full minute shows as one. */
export function countdown(ms: number): string {
  const s = Math.ceil(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const pad = (n: number) => String(n).padStart(2, '0');
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${pad(m)}:${pad(s % 60)}`;
}
export function stopwatchParts(ms: number): [string, string] {
  const s = Math.floor(ms / 1000);
  const h = Math.floor(s / 3600);
  const pad = (n: number) => String(n).padStart(2, '0');
  return [`${h ? `${h}:` : ''}${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`, String(Math.floor(ms % 1000)).padStart(3, '0')];
}
