import { motion } from 'motion/react';
import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Figure } from '../../scene/Figure';
import { still } from '../../scene/look';
import { Vista } from '../../scene/Scene';
import { spotAt } from '../../scene/trail';
import { useDiary } from '../../logic/diary';
import { yearJourney } from '../../logic/journey';
import { useSettings } from '../../data/store';

const EASE = [0.22, 1, 0.36, 1] as const;

/** The top of the year. Shown once, when everything that was set out for 2027 has been reached. */
export function Summit({ onDone }: { onDone: () => void }) {
  const calm = still();
  const button = useRef<HTMLButtonElement>(null);
  const climber = useRef<SVGGElement>(null);
  const { name } = useSettings();
  const { waypoints } = yearJourney(useDiary());
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    button.current?.focus({ preventScroll: true });
    const keys = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onDone();
      if (e.key === 'Tab') e.preventDefault();
    };
    addEventListener('keydown', keys);
    const wait = setTimeout(() => climber.current && !calm && (climber.current.dataset.dance = 'summit'), 1100);
    const rest = setTimeout(() => delete climber.current?.dataset.dance, 4900);
    return () => {
      removeEventListener('keydown', keys);
      clearTimeout(wait);
      clearTimeout(rest);
      before?.focus?.({ preventScroll: true });
    };
  }, [onDone, calm]);
  const come = (delay: number) => ({ initial: { opacity: 0, y: calm ? 0 : 26 }, animate: { opacity: 1, y: 0 }, transition: calm ? { duration: 0 } : { delay, duration: 1.1, ease: EASE } });
  const top = spotAt('year', 1);
  const who = name.trim().split(/\s+/)[0];
  return createPortal(
    <motion.div role="dialog" aria-modal="true" aria-label="The summit of 2027" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: calm ? 0 : 0.8 }} className="fixed inset-0 z-[95] overflow-hidden">
      <Vista mode="year" phase="morning" lift={calm ? undefined : { delay: 0.2, duration: 2.6 }}>
        <svg viewBox="0 0 1600 900">
          <g transform={`translate(${top.x - 4} ${top.y + 1}) scale(1.35)`}>
            <path d="M15 0V-42" stroke="#33312b" strokeWidth="1.8" strokeLinecap="round" />
            <path className="summit-flag" d="M16-41.500C24-46 30-37 40-41v15.500C30-21.500 24-30.500 16-26Z" fill="var(--flag)" />
            <g ref={climber} className="climber">
              <Figure dark={false} />
            </g>
          </g>
        </svg>
      </Vista>
      <div className="lit relative flex h-full flex-col px-7 pt-[9vh] pb-9 text-sky-ink sm:px-[7vw] sm:pt-[13vh]" data-phase="morning" data-tone="light">
        <motion.h2 className="max-w-[11ch] font-serif text-[clamp(2.8rem,7.4vw,6rem)] leading-[1.03] font-medium tracking-[-0.03em]" {...come(0.7)}>
          You reached the summit of 2027{who ? `, ${who}` : ''}.
        </motion.h2>
        <motion.p className="mt-5 max-w-md font-serif text-[clamp(1.1rem,1.9vw,1.4rem)] leading-snug italic" {...come(1.3)}>
          {waypoints.length === 1 ? 'What you set out to do is done.' : `All ${waypoints.length} milestones, one step at a time.`} Look how far you have climbed.
        </motion.p>
        <motion.div className="mt-auto sm:mt-10" {...come(2)}>
          <button ref={button} type="button" onClick={onDone} className="h-12 rounded-control bg-[#fdf8ec] px-6 text-[1rem] font-medium text-[#1f3a2c] shadow-[0_14px_30px_-16px_rgb(20_40_30/0.6)] transition hover:bg-white active:scale-[0.985] max-sm:w-full">
            Enjoy the view
          </button>
        </motion.div>
      </div>
    </motion.div>,
    document.body,
  );
}
