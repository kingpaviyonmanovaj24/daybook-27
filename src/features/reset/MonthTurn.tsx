import { motion } from 'motion/react';
import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Vista } from '../../scene/Scene';
import { prepare, still } from '../../scene/look';
import type { Phase } from '../../data/types';

const NIGHT: Phase = 'night';
const DAWN: Phase = 'dawn';
const MORNING: Phase = 'morning';
export const readyToTurn = () => prepare('year', [NIGHT, DAWN, MORNING]);

const EASE = [0.22, 1, 0.36, 1] as const;

/** One month ends with the night, and the next arrives with the light. Shown when a new month is begun. */
export function MonthTurn({ from, to, theme, priorities, onDone }: { from: string; to: string; theme: string; priorities: string[]; onDone: () => void }) {
  const calm = still();
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    button.current?.focus({ preventScroll: true });
    const keys = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onDone();
      // the button is the only thing here, so the keyboard stays on it
      if (e.key === 'Tab') e.preventDefault();
    };
    addEventListener('keydown', keys);
    return () => {
      removeEventListener('keydown', keys);
      before?.focus?.({ preventScroll: true });
    };
  }, [onDone]);
  const t = (delay: number, duration = 1.1) => (calm ? { duration: 0 } : { delay, duration, ease: EASE });
  const come = (delay: number, y = 18) => ({ initial: { opacity: 0, y }, animate: { opacity: 1, y: 0 }, transition: t(delay) });
  const word = '[grid-area:1/1] font-serif text-[clamp(3.4rem,10vw,8rem)] leading-[1.05] font-medium tracking-[-0.03em]';
  return createPortal(
    <motion.div role="dialog" aria-modal="true" aria-label={`${to} begins`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: calm ? 0 : 0.7 }} className="fixed inset-0 z-[95] overflow-hidden">
      <Vista mode="year" phase={NIGHT} />
      <motion.div className="absolute inset-0" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={calm ? { duration: 0 } : { delay: 1, duration: 1.7, ease: 'easeInOut' }}>
        <Vista mode="year" phase={DAWN} moonless />
      </motion.div>
      <motion.div className="absolute inset-0" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={calm ? { duration: 0 } : { delay: 2.3, duration: 2, ease: 'easeInOut' }}>
        <Vista mode="year" phase={MORNING} lift={calm ? undefined : { delay: 2.3, duration: 3.4 }} />
      </motion.div>
      <div className="lit relative flex h-full flex-col px-7 pt-[9vh] pb-9 text-sky-ink sm:px-[7vw] sm:pt-[13vh]" data-phase={MORNING} data-tone="light">
        <div className="grid">
          <motion.p aria-hidden className={`${word} lit text-sky-ink`} data-phase={NIGHT} initial={{ opacity: calm ? 0 : 1, y: 0 }} animate={{ opacity: 0, y: calm ? 0 : 46 }} transition={calm ? { duration: 0 } : { delay: 1.2, duration: 1.3, ease: 'easeIn' }}>
            {from}
          </motion.p>
          <motion.h2 className={word} {...come(2.9, 54)}>
            {to}
          </motion.h2>
        </div>
        {theme && (
          <motion.p className="mt-4 max-w-xl font-serif text-[clamp(1.2rem,2.2vw,1.6rem)] leading-snug italic" {...come(3.5)}>
            {theme}
          </motion.p>
        )}
        {priorities.length > 0 && (
          <ol className="mt-7 max-w-md space-y-2 text-[1.04rem]">
            {priorities.map((p, i) => (
              <motion.li key={i} className="flex gap-4" {...come(3.9 + i * 0.14, 12)}>
                <span className="w-4 font-serif italic opacity-75">{i + 1}</span>
                <span className="min-w-0">{p}</span>
              </motion.li>
            ))}
          </ol>
        )}
        <motion.div className="mt-auto sm:mt-10" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={t(4.2)}>
          <button ref={button} type="button" onClick={onDone} className="h-12 rounded-control bg-[#fdf8ec] px-6 text-[1rem] font-medium text-[#1f3a2c] shadow-[0_14px_30px_-16px_rgb(20_40_30/0.6)] transition hover:bg-white active:scale-[0.985] max-sm:w-full">
            Step into {to}
          </button>
        </motion.div>
      </div>
    </motion.div>,
    document.body,
  );
}
