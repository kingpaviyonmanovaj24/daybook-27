import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router';
import { dayJourney, STAGES, yearJourney } from '../../logic/journey';
import { useDiary } from '../../logic/diary';
import { cheerOnce, saveDay } from '../../logic/actions';
import { rows } from '../../data/store';
import { cheer } from '../../lib/cheer';
import { noteClimb } from '../../scene/stage';
import { toast } from '../../ui/toast';
import { openJourney } from './state';

/** Marks the moments worth stopping for: today's summit, a new stage of the climb, and the top of the year. */
export function useMilestoneMoments() {
  const diary = useDiary();
  const go = useNavigate();
  const seen = useRef<{ day: string; dayDone: boolean; stage: number; size: number } | null>(null);
  useEffect(() => {
    const day = dayJourney(diary, diary.today);
    const year = yearJourney(diary);
    const now = { day: diary.today, dayDone: day.percent === 100, stage: year.stage, size: year.waypoints.length };
    noteClimb(day.progress, year.progress);
    const was = seen.current;
    seen.current = now;
    if (!was || was.day !== now.day) return;
    if (now.dayDone && !was.dayDone && day.waypoints.length > 1) cheerOnce('day', undefined, 'Everything you planned is done.');
    // adding goals changes the size of the mountain, not the climb, so it is not celebrated
    if (now.stage <= was.stage || now.size !== was.size) return;
    if (now.stage === 6) {
      // once in the year, on whichever device it happens
      if (rows<'day_notes'>(diary.t.day_notes).some((n) => n.cheered.includes('summit'))) return;
      saveDay(diary.today, { cheered: [...(diary.t.day_notes[`day:${diary.today}`]?.cheered ?? []), 'summit'] });
      cheer('summit');
    } else toast(`Your year: ${STAGES[now.stage]!.name.toLowerCase()}`, { kind: 'milestone', slot: 'stage', life: 8000, action: { label: 'See the view', run: () => { go('/today'); openJourney('year'); } } });
  }, [diary, go]);
}
