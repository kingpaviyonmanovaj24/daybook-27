import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router';
import { STAGES } from '../../logic/journey';
import { dayJourney, yearJourney } from '../../logic/journey';
import { useDiary } from '../../logic/diary';
import { chime } from '../../lib/alerts';
import { toast } from '../../ui/toast';
import { openJourney } from './state';

/** Marks the moments worth stopping for: a new stage of the climb, and the summit. */
export function useMilestoneMoments() {
  const diary = useDiary();
  const go = useNavigate();
  const seen = useRef<{ day: string; dayDone: boolean; stage: number; size: number } | null>(null);
  useEffect(() => {
    const day = dayJourney(diary, diary.today);
    const year = yearJourney(diary);
    const now = { day: diary.today, dayDone: day.percent === 100, stage: year.stage, size: year.waypoints.length };
    const was = seen.current;
    seen.current = now;
    if (!was || was.day !== now.day) return;
    if (now.dayDone && !was.dayDone) {
      chime('done');
      toast('You reached today\u2019s summit', { kind: 'milestone', detail: 'Everything you planned is done. Enjoy the view.', life: 7000 });
    }
    // adding goals changes the size of the mountain, not the climb, so it is not celebrated
    if (now.stage > was.stage && now.size === was.size)
      toast(now.stage === 6 ? 'You reached the summit of 2027' : `Your year: ${STAGES[now.stage]!.name.toLowerCase()}`, { kind: 'milestone', life: 8000, action: { label: 'See the view', run: () => { go('/today'); openJourney('year'); } } });
  }, [diary, go]);
}
