import { AnimatePresence, motion } from 'motion/react';
import { memo, useMemo, type ReactNode } from 'react';
import { rng } from './random';
import { moonPath, moonPhase } from './moon';
import { sceneUrl, toneOf, useLook, type Mode } from './look';
import { spotAt, trailPath } from './trail';
import { Climber } from './Climber';
import { isHeld, useStage } from './stage';
import { useDiary } from '../logic/diary';
import { dayJourney, yearJourney } from '../logic/journey';
import { useClock } from '../lib/clock';
import type { Phase } from '../data/types';

/** The world behind every page. */
export function Scene() {
  const { phase, mode, quiet } = useLook();
  const diary = useDiary();
  const today = diary.today;
  const journey = useMemo(() => (mode === 'day' ? dayJourney(diary, today) : yearJourney(diary)), [diary, today, mode]);
  const dark = toneOf(phase) === 'dark';
  // while a page is still in front of it, the climber waits where they were
  const from = useStage((s) => (isHeld(s) && s.mode === mode ? s.from : null));
  const p = from ?? journey.progress;
  const flags = useMemo(() => (from === null ? journey.flags : journey.flags.filter((f) => f.at <= from + 1e-6)), [journey, from]);
  // on a trip to the mountain, come closer to where the climber is going
  const near = useStage((s) => s.phase === 'lift' || s.phase === 'play');
  const there = spotAt(mode, journey.progress);
  return (
    <div className="scene" data-quiet={quiet || undefined} aria-hidden>
      <div className="stage stage-live" data-near={near || undefined} style={{ transformOrigin: `${(there.x / 16).toFixed(2)}% ${(there.y / 9 - 2).toFixed(2)}%` }}>
        <div className="stage-sky" />
        <Heavens phase={phase} live={!quiet} />
        {/* first light gathers behind the summit as the climb goes on */}
        <div style={{ background: 'radial-gradient(26% 34% at 68% 12%, rgb(var(--mist) / 0.85), transparent 70%)', opacity: 0.08 + p * 0.55, transition: 'opacity 2.4s ease' }} />
        <AnimatePresence key={phase} initial={false}>
          <motion.img key={mode} src={sceneUrl(mode, phase)} alt="" className="stage-image" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 1.1, ease: 'easeInOut' }} />
        </AnimatePresence>
        <Mist progress={p} />
        <Path key={mode} mode={mode} progress={p} flags={flags} dark={dark} live={!quiet} />
      </div>
      <div className="scene-veil" />
      <div className="scene-wash" />
    </div>
  );
}

/** The landscape alone, in the light of another hour. `lift` brings the sun or the moon up behind the mountain. */
export function Vista({ mode, phase, lift, moonless, children }: { mode: Mode; phase: Phase; lift?: { delay: number; duration: number }; moonless?: boolean; children?: ReactNode }) {
  return (
    <div className="scene lit" data-phase={phase} data-tone={toneOf(phase)} style={{ position: 'absolute', zIndex: 0 }} aria-hidden>
      <div className="stage">
        <div className="stage-sky" />
        <motion.div className="[&>svg]:size-full [&>svg]:overflow-visible" initial={{ y: lift ? '17%' : 0 }} animate={{ y: 0 }} transition={lift && { ...lift, ease: [0.2, 0.7, 0.25, 1] }}>
          <Heavens phase={phase} live={false} moonless={moonless} />
        </motion.div>
        <img src={sceneUrl(mode, phase)} alt="" className="stage-image" />
        {children}
      </div>
      <div className="scene-veil" />
    </div>
  );
}

/** Cloud on the upper mountain that lifts as the climber nears it. */
function Mist({ progress: p }: { progress: number }) {
  const clear = (a: number, b: number) => 1 - Math.max(0, Math.min(1, (p - a) / (b - a)));
  const bank = 'radial-gradient(38% 46% at 34% 54%, rgb(var(--mist) / 0.94), transparent 72%), radial-gradient(40% 40% at 66% 46%, rgb(var(--mist) / 0.86), transparent 72%), radial-gradient(48% 30% at 50% 72%, rgb(var(--mist) / 0.8), transparent 74%)';
  const at = (left: number, top: number, width: number, height: number, opacity: number) => ({ inset: 'auto', left: `${left}%`, top: `${top}%`, width: `${width}%`, height: `${height}%`, background: bank, opacity });
  return (
    <>
      <div className="mist" style={at(52, 9, 33, 15, 0.78 * clear(0.5, 0.8))} />
      <div className="mist" style={at(46, 21, 40, 15, 0.62 * clear(0.26, 0.6))} />
      <div className="mist" style={at(42, 33, 44, 13, 0.46 * clear(0.08, 0.38))} />
    </>
  );
}

const Path = memo(function Path({ mode, progress, flags, dark, live }: { mode: Mode; progress: number; flags: { at: number; title: string }[]; dark: boolean; live: boolean }) {
  const d = useMemo(() => trailPath(mode), [mode]);
  const shown = flags.length > 12 ? flags.filter((_, i) => i % Math.ceil(flags.length / 12) === 0) : flags;
  const line = dark ? '#ffe3b3' : '#fffaf0';
  return (
    <svg viewBox="0 0 1600 900">
      <defs>
        <radialGradient id="lamp">
          <stop offset="0" stopColor="#ffd28a" stopOpacity="0.5" />
          <stop offset="0.35" stopColor="#ffbf66" stopOpacity="0.17" />
          <stop offset="1" stopColor="#ffb14d" stopOpacity="0" />
        </radialGradient>
      </defs>
      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        <path d={d} stroke={dark ? '#050a14' : '#24423a'} strokeOpacity="0.26" strokeWidth="4.6" />
        <path d={d} stroke={line} strokeOpacity={dark ? 0.42 : 0.72} strokeWidth="1.9" strokeDasharray="0.4 6.6" />
        <motion.path d={d} stroke={line} strokeWidth="2.6" pathLength={1} strokeDasharray="1 1.01" initial={false} animate={{ strokeDashoffset: 1 - progress, opacity: progress > 0 ? 1 : 0 }} transition={{ duration: 2, ease: [0.45, 0.05, 0.35, 1] }} />
      </g>
      <Camps mode={mode} progress={progress} dark={dark} live={live} />
      {shown.map((f, i) => {
        const s = spotAt(mode, f.at);
        return (
          <g key={`${i}-${f.at.toFixed(4)}`} transform={`translate(${s.x + 5} ${s.y}) scale(${s.scale * 0.86})`}>
            <g className="flag-new">
              <path d="M0 0V-19" stroke={dark ? '#e9dcc2' : '#3c3a33'} strokeWidth="1.3" strokeLinecap="round" />
              <path d="M.6-18.6 12-14.9.6-11.2Z" fill="var(--flag)" />
            </g>
          </g>
        );
      })}
      <Climber mode={mode} progress={progress} dark={dark} />
    </svg>
  );
});

/** Things that come into view along the way: a tent, a hut with a lit window, a line of flags, birds near the top. */
function Camps({ mode, progress: p, dark, live }: { mode: Mode; progress: number; dark: boolean; live: boolean }) {
  const place = (at: number, dx: number, dy: number, k = 1) => {
    const s = spotAt(mode, at);
    return `translate(${s.x + dx} ${s.y + dy}) scale(${s.scale * k})`;
  };
  const shown = (from: number) => ({ className: 'camp', style: { opacity: p >= from ? 1 : 0 } });
  const wood = dark ? '#2a3344' : '#5c4a3a';
  const canvasLit = dark ? '#f2bd6e' : '#e9dcc0';
  return (
    <g>
      {/* trailhead marker, always there */}
      <g transform={place(0, -22, 2)}>
        <path d="M0 0V-20" stroke={wood} strokeWidth="2.2" strokeLinecap="round" />
        <path d="M-1-20h13l4 3.4-4 3.4H-1Z" fill={dark ? '#4a5872' : '#8a6f55'} />
      </g>
      <g {...shown(0.11)}>
        <g transform={place(0.2, mode === 'day' ? -34 : 26, 7, 0.95)}>
          <path d="M-17 0-1-19 15 0Z" fill={canvasLit} opacity={dark ? 0.9 : 1} />
          <path d="M-1-19 15 0h6L3-19.6Z" fill={dark ? '#b8823f' : '#b9a988'} />
          <path d="M-5.6 0-1-12.6 3.4 0Z" fill={dark ? '#5a3a16' : '#4c4536'} />
        </g>
      </g>
      <g {...shown(0.41)}>
        <g transform={place(0.47, mode === 'day' ? 24 : -30, 5, 0.9)}>
          <path d="M-13 0v-11h26V0Z" fill={wood} />
          <path d="M-17-10.4 0-21.6 17-10.4Z" fill={dark ? '#18202f' : '#3d352c'} />
          <rect x="-7.5" y="-8.4" width="5.6" height="5" fill={dark ? '#ffd58e' : '#d8e4e6'} />
          <rect x="3" y="-8.8" width="5" height="8.8" fill={dark ? '#10161f' : '#33291f'} />
          <path d="M8.4-19.6v-5" stroke={wood} strokeWidth="2.6" />
        </g>
      </g>
      <g {...shown(0.81)}>
        <g transform={place(0.86, 0, -3, 0.9)}>
          <path d="M-26 1V-15M22-3v-16" stroke={dark ? '#c7bda8' : '#4a4740'} strokeWidth="1.2" />
          <path d="M-26-15Q-2-7 22-19" fill="none" stroke={dark ? '#c7bda8' : '#4a4740'} strokeWidth="0.7" />
          {['#c8402a', '#e2b04a', '#f4efe2', '#4d8f63', '#3f77ab'].map((c, i) => {
            const t = (i + 0.7) / 5.6;
            return <rect key={c} x={-26 + 48 * t} y={-14.6 + 13 * t * (1 - t) - 4 * t} width="5.4" height="6" fill={c} opacity={dark ? 0.8 : 0.95} />;
          })}
        </g>
      </g>
      <g {...shown(0.61)} fill="none" stroke={dark ? '#c3cede' : '#33424c'} strokeWidth="1.8" strokeLinecap="round">
        {[
          [936, 132, 1],
          [968, 116, 0.8],
          [908, 108, 0.65],
        ].map(([x, y, k]) => (
          <path key={x} transform={`translate(${x} ${y}) scale(${k})`} d="M-10-3.4Q-5-7.4 0 0 5-7.4 10-3.4" />
        ))}
      </g>
      <g {...shown(1)}>
        <g transform={place(1, 9, 1, 1.25)}>
          <path d="M0 0V-34" stroke={dark ? '#f1e6cf' : '#33312b'} strokeWidth="1.7" strokeLinecap="round" />
          <path d="M.8-33.4C8-37.4 13-29.6 22-33v13C13-16.6 8-24.6.8-20.6Z" fill="var(--flag)" style={{ transformBox: 'fill-box', transformOrigin: '0 50%', animation: live ? 'flutter 2.6s ease-in-out infinite' : undefined }} />
        </g>
      </g>
    </g>
  );
}

const STARS = (() => {
  const r = rng(2027);
  const star = (y: number) => ({ x: r() * 1600, y, s: 0.45 + r() ** 3 * 1.35, o: (0.25 + r() * 0.7) * (1 - Math.max(0, y) / 460) });
  // the second group lies above the picture and is only seen on phones, where the sky is taller
  return [...Array.from({ length: 170 }, () => star(r() ** 1.45 * 330)), ...Array.from({ length: 90 }, () => star(-r() * 420))];
})();
/** How much of the night sky shows in each environment. */
const STARLIGHT: Partial<Record<Phase, number>> = { dawn: 0.5, night: 0.85, midnight: 0.72 };
const MOON: Partial<Record<Phase, [x: number, y: number, r: number, o: number]>> = { dawn: [925, 92, 20, 0.92], night: [1392, 118, 27, 1], midnight: [1420, 92, 20, 0.66] };

const Heavens = memo(function Heavens({ phase, live, moonless }: { phase: Phase; live: boolean; moonless?: boolean }) {
  const day = useClock((c) => c.real);
  const cycle = useMemo(() => moonPhase(new Date(`${day}T12:00:00Z`)), [day]);
  const light = STARLIGHT[phase];
  const moon = moonless ? undefined : MOON[phase];
  return (
    <svg viewBox="0 0 1600 900">
      <defs>
        <radialGradient id="halo">
          <stop offset="0" stopColor="#dfe8f7" stopOpacity="0.36" />
          <stop offset="0.3" stopColor="#bccdea" stopOpacity="0.11" />
          <stop offset="1" stopColor="#bccdea" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="sunrise">
          <stop offset="0" stopColor="#fffbe9" />
          <stop offset="0.1" stopColor="#fff2c8" stopOpacity="0.96" />
          <stop offset="0.2" stopColor="#ffe3a0" stopOpacity="0.5" />
          <stop offset="0.5" stopColor="#ffd98e" stopOpacity="0.2" />
          <stop offset="1" stopColor="#ffd98e" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="sunset">
          <stop offset="0" stopColor="#fff6dc" />
          <stop offset="0.09" stopColor="#ffe9b4" stopOpacity="0.97" />
          <stop offset="0.18" stopColor="#ffc377" stopOpacity="0.55" />
          <stop offset="0.5" stopColor="#ff9d5e" stopOpacity="0.24" />
          <stop offset="1" stopColor="#ff8f5e" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="noon">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.95" />
          <stop offset="0.14" stopColor="#ffffff" stopOpacity="0.55" />
          <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
        </radialGradient>
      </defs>
      {light && (
        <g opacity={light}>
          {STARS.map((s, i) => (
            <circle key={i} className={live && i % 23 === 0 ? 'star star-live' : 'star'} cx={s.x} cy={s.y} r={s.s} opacity={s.o} style={live && i % 23 === 0 ? { animationDelay: `${(i % 7) * -1.3}s` } : undefined} />
          ))}
        </g>
      )}
      {moon && (
        // at dawn it stands beside the summit, where a narrow screen has the greeting
        <g transform={`translate(${moon[0]} ${moon[1]})`} opacity={moon[3]} className={phase === 'dawn' ? 'max-lg:hidden' : undefined}>
          <circle r={moon[2] * 7} fill="url(#halo)" opacity={0.25 + 0.75 * (1 - Math.abs(cycle - 0.5) * 2)} />
          <circle r={moon[2]} fill="#c9d6ec" opacity="0.08" />
          <path d={moonPath(cycle, moon[2])} fill="#f3eedd" transform="rotate(-18)" />
        </g>
      )}
      {phase === 'morning' && <circle cx="566" cy="300" r="250" fill="url(#sunrise)" />}
      {phase === 'evening' && <circle cx="1452" cy="286" r="290" fill="url(#sunset)" />}
      {phase === 'afternoon' && <circle cx="386" cy="70" r="230" fill="url(#noon)" />}
    </svg>
  );
});
