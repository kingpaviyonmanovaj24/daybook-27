/**
 * The short trip to the mountain. Whenever something is finished and the mountain is not in plain sight,
 * the page sinks away, the climb is shown as it is on Today, and the page comes back exactly as it was left.
 * The page is never closed: its place, its open folds and anything half written stay.
 */
import { create } from 'zustand';
import { CHEER_RANK, type Cheer, type CheerKind } from '../lib/cheer';
import { clock } from '../lib/clock';
import { readDiary } from '../logic/diary';
import { dayJourney, yearJourney } from '../logic/journey';
import { settings } from '../data/store';
import { scroller } from '../ui/cn';
import { showMode, still, useLook, type Mode } from './look';

/** off · gather (waits a moment for more ticks) · lift (the page leaves) · play (the climber moves) · back (the page returns) */
type Phase = 'off' | 'gather' | 'lift' | 'play' | 'back';
interface Stage {
  phase: Phase;
  mode: Mode;
  /** Where the climber stood before. Held until the page is out of the way. */
  from: number;
  cheer: Cheer | null;
}
export const useStage = create<Stage>()(() => ({ phase: 'off', mode: 'day', from: 0, cheer: null }));
export const isHeld = (s: Stage) => s.phase === 'gather' || s.phase === 'lift';

const GATHER = 650;
const LIFT = 700;
const LINGER = 700;
export const BACK = 480;
/** However the climb goes, nobody is kept longer than this. */
const LONGEST = 9000;
const SHOWN: readonly CheerKind[] = ['task', 'study', 'habit', 'milestone', 'day', 'goal'];

const known: Record<Mode, number> = { day: 0, year: 0 };
/** Remembers where both climbs stand, to tell afterwards whether something moved them. */
export const noteClimb = (day: number, year: number) => void Object.assign(known, { day, year });

let timer = 0;
let before: { quiet: boolean; mode: Mode; focus: HTMLElement | null; scroll: number } | null = null;

/** The climber can be seen where they are, with nothing over them. */
function inSight(mode: Mode): boolean {
  const look = useLook.getState();
  const el = document.querySelector('.scene .climber');
  // a glimpse between two cards is not a view: only the top of Today counts
  if (look.quiet || look.mode !== mode || !el || scroller().scrollTop > 40) return false;
  const r = el.getBoundingClientRect();
  const [x, y] = [r.left + r.width / 2, r.top + r.height / 2];
  if (y < 0 || y > innerHeight || x < 0 || x > innerWidth) return false;
  return [[0, 0], [-60, -50], [60, -50], [-60, 40], [60, 40]].every(([dx, dy]) => !document.elementsFromPoint(x + dx!, y + dy!).some((e) => e.closest('.glass, .glass-solid, .paper')));
}

/** Decides whether this is worth a trip. True when the mountain will tell it, so no other message is needed. */
export function consider(c: Cheer): boolean {
  const now = useStage.getState();
  if (c.kind === 'summit') {
    // the summit has a view of its own
    if (now.phase !== 'off') end();
    return false;
  }
  if (now.phase !== 'off' && now.phase !== 'back') {
    if (SHOWN.includes(c.kind) && (!now.cheer || CHEER_RANK.indexOf(c.kind) >= CHEER_RANK.indexOf(now.cheer.kind))) useStage.setState({ cheer: c });
    if (now.phase === 'gather') wait();
    return SHOWN.includes(c.kind);
  }
  if (!SHOWN.includes(c.kind) || !settings().showClimb || document.hidden || document.querySelector('[role=dialog], [role=alertdialog]')) return false;
  const diary = readDiary();
  const moved: Mode | null = dayJourney(diary, clock().today).progress > known.day + 1e-6 ? 'day' : yearJourney(diary).progress > known.year + 1e-6 ? 'year' : null;
  if (!moved && c.part) return false;
  // finished something from another day, or the summit is already reached: the climber still dances for it
  const mode = moved ?? (c.kind === 'milestone' || c.kind === 'goal' ? 'year' : 'day');
  if (inSight(mode)) return false;
  useStage.setState({ phase: 'gather', mode, from: known[mode], cheer: c });
  wait();
  return true;
}
function wait() {
  clearTimeout(timer);
  timer = window.setTimeout(() => void lift(), GATHER);
}
async function lift() {
  const { quiet, mode } = useLook.getState();
  before = { quiet, mode, focus: document.activeElement instanceof HTMLElement ? document.activeElement : null, scroll: scroller().scrollTop };
  useStage.setState({ phase: 'lift' });
  useLook.setState({ quiet: false });
  const at = performance.now();
  await showMode(useStage.getState().mode);
  clearTimeout(timer);
  timer = window.setTimeout(() => {
    if (useStage.getState().phase !== 'lift') return;
    useStage.setState({ phase: 'play' });
    // without movement there is only the new place on the path to look at
    timer = window.setTimeout(leave, still() ? 2800 : LONGEST);
  }, Math.max(0, LIFT - (performance.now() - at)));
}
/** Called by the climber when the dance is over. */
export function danced() {
  if (useStage.getState().phase !== 'play') return;
  clearTimeout(timer);
  timer = window.setTimeout(leave, LINGER);
}
/** Back to the page, now. */
export function leave() {
  const { phase } = useStage.getState();
  if (phase !== 'lift' && phase !== 'play') return;
  clearTimeout(timer);
  useStage.setState({ phase: 'back' });
  if (before) {
    useLook.setState({ quiet: before.quiet });
    scroller().scrollTop = before.scroll;
  }
  timer = window.setTimeout(end, BACK);
}
function end() {
  clearTimeout(timer);
  const was = before;
  before = null;
  useStage.setState({ phase: 'off', cheer: null });
  if (!was) return;
  useLook.setState({ quiet: was.quiet });
  void showMode(was.mode);
  if (was.focus?.isConnected) requestAnimationFrame(() => was.focus!.focus({ preventScroll: true }));
}
/** Someone went to another page meanwhile: that page decides how the mountain looks. */
export function forget() {
  if (useStage.getState().phase === 'off') return;
  before = null;
  end();
}
