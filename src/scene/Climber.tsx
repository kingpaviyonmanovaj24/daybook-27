import { animate } from 'motion/react';
import { useEffect, useRef } from 'react';
import { Figure } from './Figure';
import { still, type Mode } from './look';
import { danced, isHeld, useStage } from './stage';
import { spotAt } from './trail';
import { onCheer, type CheerKind } from '../lib/cheer';

/** How long each dance lasts, in milliseconds. The steps themselves are in scene.css. */
const DANCE = { small: 1600, big: 2400, summit: 3800 } as const;
type Dance = keyof typeof DANCE;
const DANCES: Partial<Record<CheerKind, Dance>> = { task: 'small', study: 'small', habit: 'small', focus: 'small', milestone: 'big', day: 'big', goal: 'big', summit: 'summit' };
const LARGER: readonly Dance[] = ['small', 'big', 'summit'];

/**
 * The person on the path. Moves along the real trail when progress changes, dances for a moment once
 * they arrive if something was finished, and stands still otherwise.
 * Written straight to the DOM so a climb does not re-render anything.
 */
export function Climber({ mode, progress, dark }: { mode: Mode; progress: number; dark: boolean }) {
  const ref = useRef<SVGGElement>(null);
  const at = useRef<{ mode: Mode; p: number } | null>(null);
  /** A dance that is waiting for the climb to end. Several finished tasks share one. */
  const wish = useRef<Dance | null>(null);
  const timer = useRef(0);
  const dance = useRef(() => {
    const el = ref.current;
    const what = wish.current;
    if (!el || el.dataset.walking !== undefined || isHeld(useStage.getState())) return;
    if (still()) return;
    if (!what) return danced();
    wish.current = null;
    el.dataset.dance = what;
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      delete el.dataset.dance;
      danced();
    }, DANCE[what]);
  }).current;

  useEffect(() => {
    let wait = 0;
    const stop = onCheer(({ kind }) => {
      const asked = DANCES[kind];
      if (!asked || still() || document.hidden) return;
      if (!wish.current || LARGER.indexOf(asked) > LARGER.indexOf(wish.current)) wish.current = asked;
      // the step up the mountain comes first, if there is one
      clearTimeout(wait);
      wait = window.setTimeout(() => ref.current?.dataset.dance === undefined && dance(), 160);
    });
    // the page has just made room: walk, or if the path is no longer than before, dance on the spot
    const seen = useStage.subscribe((s, was) => {
      if (s.phase !== 'play' || was.phase === 'play') return;
      // the other mountain has its own climber, who has not heard the news yet
      wish.current ??= (s.cheer && DANCES[s.cheer.kind]) ?? null;
      wait = window.setTimeout(dance, 260);
    });
    return () => {
      stop();
      seen();
      clearTimeout(wait);
      clearTimeout(timer.current);
    };
  }, [dance]);

  useEffect(() => {
    const el = ref.current!;
    const place = (p: number) => {
      const s = spotAt(mode, p);
      el.setAttribute('transform', `translate(${s.x.toFixed(2)} ${s.y.toFixed(2)}) scale(${(s.scale * s.facing).toFixed(3)} ${s.scale.toFixed(3)})`);
    };
    const from = at.current;
    if (!from || from.mode !== mode || still() || document.hidden || from.p === progress) {
      at.current = { mode, p: progress };
      place(progress);
      return;
    }
    // a new step interrupts the dance, which then happens once, at the new place
    if (el.dataset.dance !== undefined) {
      clearTimeout(timer.current);
      if (progress > from.p) wish.current ??= el.dataset.dance as Dance;
      delete el.dataset.dance;
    }
    el.dataset.walking = '';
    const walk = animate(from.p, progress, {
      duration: Math.min(4.5, 1.1 + Math.abs(progress - from.p) * 6),
      ease: [0.45, 0.05, 0.35, 1],
      onUpdate: (p) => {
        at.current = { mode, p };
        place(p);
      },
      onComplete: () => {
        delete el.dataset.walking;
        dance();
      },
    });
    return () => {
      walk.stop();
      delete el.dataset.walking;
    };
  }, [mode, progress, dance]);

  return (
    <g ref={ref} className="climber">
      {dark && <circle cx="7" cy="-25" r="64" fill="url(#lamp)" />}
      <ellipse className="climber-shadow" cx="0" cy="0.4" rx="8.5" ry="1.9" fill="#000" opacity={dark ? 0.35 : 0.22} />
      <Figure dark={dark} />
    </g>
  );
}
