/** Which light the diary is in, and how it changes from one to the next. */
import { flushSync } from 'react-dom';
import { create } from 'zustand';
import type { Phase, Settings } from '../data/types';

const scenes = import.meta.glob('../assets/scenery/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
export type Mode = 'day' | 'year';
export const sceneUrl = (mode: Mode, phase: Phase) => scenes[`../assets/scenery/${mode}-${phase}.webp`]!;
/** A small copy, for choosing a landscape in Settings. */
export const smallScene = (phase: Phase) => scenes[`../assets/scenery/small-${phase}.webp`]!;
export const toneOf = (phase: Phase): 'light' | 'dark' => (phase === 'morning' || phase === 'afternoon' || phase === 'evening' ? 'light' : 'dark');

interface Look {
  phase: Phase;
  /** Which mountain is standing: today's, or the year's. */
  mode: Mode;
  /** Pages other than Today soften the landscape so their own content leads. */
  quiet: boolean;
}
const root = typeof document === 'undefined' ? null : document.documentElement;
export const useLook = create<Look>()(() => ({ phase: (root?.dataset.phase as Phase) || 'morning', mode: 'day', quiet: true }));

/** Motion is off, by the system or by the diary's own setting. */
export const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches || root!.dataset.calm !== undefined;
const loaded = new Map<string, Promise<void>>();
/** Fetches and decodes a scene before it is shown, so the crossfade never reveals a gap. */
function ready(url: string): Promise<void> {
  let p = loaded.get(url);
  if (!p) {
    const img = new Image();
    img.src = url;
    p = img.decode().catch(() => undefined);
    loaded.set(url, p);
  }
  return p;
}

/** Has several scenes ready before they are shown one after another. */
export const prepare = (mode: Mode, phases: Phase[]) => Promise.all(phases.map((p) => ready(sceneUrl(mode, p))));

function dress(phase: Phase) {
  root!.dataset.phase = phase;
  root!.dataset.tone = toneOf(phase);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', getComputedStyle(root!).getPropertyValue('--sky-top').trim());
}

let wanted: Phase | null = null;
export async function showPhase(next: Phase) {
  if (wanted === next || (wanted === null && useLook.getState().phase === next && root!.dataset.phase === next)) return;
  const first = wanted === null && !root!.dataset.phase;
  wanted = next;
  await ready(sceneUrl(useLook.getState().mode, next));
  if (wanted !== next) return;
  const swap = () => {
    dress(next);
    flushSync(() => useLook.setState({ phase: next }));
  };
  if (first || still() || document.hidden || !document.startViewTransition) swap();
  else document.startViewTransition(swap);
}

export async function showMode(mode: Mode) {
  if (useLook.getState().mode === mode) return;
  await ready(sceneUrl(mode, useLook.getState().phase));
  useLook.setState({ mode });
}

/** Everything about the look that comes from settings. Remembered so the next visit opens already dressed. */
export function applyPreferences(s: Pick<Settings, 'accent' | 'fonts' | 'calm' | 'theme' | 'timeZone'>) {
  root!.dataset.accent = s.accent;
  root!.dataset.fonts = s.fonts;
  if (s.calm) root!.dataset.calm = '';
  else delete root!.dataset.calm;
  try {
    localStorage.setItem('daybook:look', JSON.stringify({ accent: s.accent, fonts: s.fonts, calm: s.calm, theme: s.theme, timeZone: s.timeZone }));
  } catch {
    /* private windows may refuse; the page simply dresses a moment later next time */
  }
}
