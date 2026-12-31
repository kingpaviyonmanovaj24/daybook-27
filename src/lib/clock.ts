/**
 * One clock for the whole app. Everything that needs "now" or "today" asks here, so the chosen
 * time zone is honoured everywhere and a test can hold time still.
 */
import { create } from 'zustand';
import { clampToYear, dayOfYear, FIRST_DAY, LAST_DAY, stamp, zoned, type DateKey, type Stamp } from './dates';
import { phaseAt } from '../data/constants';
import type { Phase } from '../data/types';

export interface Clock {
  /** Today's real date, whatever the year. */
  real: DateKey;
  /** The page the diary is open at: the real date, held inside 2027. */
  today: DateKey;
  time: string;
  second: number;
  stamp: Stamp;
  phase: Phase;
  /** The diary opens a little before the year and can be read long after it. */
  season: 'before' | 'during' | 'after';
}

let zone: string | undefined;
let shift = 0;

if (import.meta.env?.DEV && typeof location !== 'undefined') {
  // development only: /?now=2027-03-14T18:30 opens the diary at that moment
  const at = new URLSearchParams(location.search).get('now');
  if (at && !Number.isNaN(Date.parse(at))) shift = Date.parse(at) - Date.now();
}

export const instant = () => new Date(Date.now() + shift);
/** The day and time a recorded moment falls on, in the diary's own time zone. */
export const local = (at: string | number | Date) => zoned(new Date(at), zone);
/** The other way round: the moment at which the diary's clock shows this day and time. */
export function momentOf(at: Stamp): number {
  const wanted = Date.parse(`${at}:00Z`);
  let guess = wanted;
  // twice, because the first correction may cross a change between summer and winter time
  for (let i = 0; i < 2; i++) {
    const z = local(guess);
    guess += wanted - Date.parse(`${z.key}T${z.time}:00Z`);
  }
  return guess;
}

function read(): Clock {
  const z = zoned(instant(), zone);
  return {
    real: z.key,
    today: clampToYear(z.key),
    time: z.time,
    second: z.second,
    stamp: stamp(z.key, z.time),
    phase: phaseAt(z.hour),
    season: z.key < FIRST_DAY ? 'before' : z.key > LAST_DAY ? 'after' : 'during',
  };
}

export const useClock = create<Clock>()(() => read());
export const clock = () => useClock.getState();
export const useToday = () => useClock((c) => c.today);
/** How many days of 2027 have begun: none before January 1, and all of them afterwards. */
export const useDaysBegun = () => useClock((c) => (c.season === 'before' ? 0 : dayOfYear(c.today)));

const listeners = new Set<() => void>();
/** Called about once a second, including while the tab is in the background. */
export const onTick = (fn: () => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};

function tick() {
  const next = read();
  const now = useClock.getState();
  if (next.second !== now.second || next.stamp !== now.stamp) useClock.setState(next);
  for (const fn of listeners) fn();
}

export function setZone(timeZone: string) {
  zone = timeZone === 'auto' ? undefined : timeZone;
  useClock.setState(read());
}

/** Background tabs throttle ordinary timers to once a minute; a tiny worker keeps the seconds honest. */
export function startClock() {
  try {
    const url = URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),1000)'], { type: 'text/javascript' }));
    const worker = new Worker(url);
    worker.onmessage = tick;
    worker.onerror = () => setInterval(tick, 1000);
  } catch {
    setInterval(tick, 1000);
  }
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && tick());
}
