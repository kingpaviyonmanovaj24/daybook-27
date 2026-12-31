import { AnimatePresence } from 'motion/react';
import { useCallback, useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { Art } from './Art';
import { apart, BigEmoji } from './Emoji';
import { Summit } from './Summit';
import { WaterMoment } from './WaterMoment';
import { settings } from '../../data/store';
import { openJourney } from '../journey/state';
import { prepare } from '../../scene/look';
import { consider, forget } from '../../scene/stage';
import { Mountain } from './Mountain';
import { wordsFor } from '../../data/cheers';
import { chime } from '../../lib/alerts';
import { CHEER_RANK, onCheer, type Cheer } from '../../lib/cheer';
import { toast } from '../../ui/toast';

/** Several things finished in one breath become one message, about the greatest of them. */
const BREATH = 90;

/** Puts a kind word on the screen when something is finished, on whatever page that happens. */
export function Cheers() {
  const go = useNavigate();
  const [summit, setSummit] = useState(false);
  const [water, setWater] = useState<{ line: string; target: number } | null>(null);
  const dry = useCallback(() => setWater(null), []);
  useEffect(() => {
    let heard: Cheer[] = [];
    let timer = 0;
    const say = () => {
      const top = heard.reduce((a, b) => (CHEER_RANK.indexOf(b.kind) >= CHEER_RANK.indexOf(a.kind) ? b : a));
      heard = [];
      if (top.kind === 'summit') {
        void prepare('year', ['morning']).then(() => setSummit(true));
        chime('done');
        return;
      }
      if (top.kind === 'water') {
        chime('done');
        setWater({ line: wordsFor('water'), target: settings().waterTarget ?? 0 });
        return;
      }
      const great = top.kind === 'day' || top.kind === 'milestone' || top.kind === 'goal';
      if (great) chime('done');
      const { words, emoji } = apart(wordsFor(top.kind));
      toast(words, {
        kind: 'cheer', slot: 'cheer', art: <><Art kind={top.kind} /><BigEmoji emoji={emoji} className="mr-1 text-[2.1rem]" /></>, detail: top.detail, life: great ? 7000 : top.kind === 'focus' ? 6000 : 4500,
        ...(top.kind === 'day' && { action: { label: 'See the view', run: () => (void go('/today'), openJourney('day')) } }),
      });
    };
    const stop = onCheer((c) => {
      // the mountain tells it in its own words
      if (consider(c)) return;
      heard.push(c);
      clearTimeout(timer);
      timer = window.setTimeout(say, BREATH);
    });
    return () => {
      stop();
      clearTimeout(timer);
    };
  }, [go]);
  const { pathname } = useLocation();
  useEffect(() => forget, [pathname]);
  return (
    <>
      <Mountain />
      <AnimatePresence>{water && <WaterMoment {...water} onDone={dry} />}</AnimatePresence>
      <AnimatePresence>{summit && <Summit onDone={() => setSummit(false)} />}</AnimatePresence>
    </>
  );
}
