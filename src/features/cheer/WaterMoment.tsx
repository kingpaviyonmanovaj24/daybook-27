import { motion } from 'motion/react';
import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { apart, BigEmoji } from './Emoji';
import { WaterGlass } from '../health/WaterGlass';
import { still } from '../../scene/look';

const STAYS = 5200;

/** The day's water, all of it. In the middle of the screen for a moment, wherever the last glass was added. */
export function WaterMoment({ line, target, onDone }: { line: string; target: number; onDone: () => void }) {
  const calm = still();
  const { words, emoji } = apart(line);
  useEffect(() => {
    const timer = setTimeout(onDone, STAYS);
    const keys = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      onDone();
    };
    addEventListener('keydown', keys, { capture: true });
    return () => {
      clearTimeout(timer);
      removeEventListener('keydown', keys, { capture: true });
    };
  }, [onDone]);
  return createPortal(
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: calm ? 0 : 0.25 }} onClick={onDone} className="fixed inset-0 z-[88] grid place-items-center p-6" style={{ background: 'color-mix(in oklab, var(--blue) 26%, rgb(8 20 36 / 0.42))' }}>
      <motion.div
        role="status"
        initial={calm ? false : { y: 30, scale: 0.92 }}
        animate={{ y: 0, scale: 1 }}
        transition={{ type: 'spring', stiffness: 260, damping: 22 }}
        className="glass-solid flex w-full max-w-sm flex-col items-center rounded-[26px] px-8 pt-9 pb-8 text-center"
        style={{ boxShadow: '0 40px 90px -40px var(--blue), inset 0 0 0 1px color-mix(in oklab, var(--blue) 40%, transparent)' }}
      >
        <div className="flex items-end gap-5">
          <WaterGlass ml={target} target={target} size={132} party />
          <BigEmoji emoji={emoji || '💧'} className="mb-6 text-[3.6rem]" />
        </div>
        <p className="mt-6 font-serif text-[1.6rem] leading-tight font-medium">{words}</p>
        <p className="t-label mt-2.5">{target.toLocaleString('en-US')} ml today. Target reached.</p>
      </motion.div>
    </motion.div>,
    document.body,
  );
}
