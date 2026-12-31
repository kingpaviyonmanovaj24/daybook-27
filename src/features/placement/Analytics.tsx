import { useMemo, useState } from 'react';
import { LEVELS, plural } from './parts';
import { useDiary, type Diary } from '../../logic/diary';
import { mockAverage, topicsIn, topicValue } from '../../logic/placement';
import { rows } from '../../data/store';
import { TOPIC_STATUS, TRACK, TRACKS } from '../../data/constants';
import type { Topic } from '../../data/types';
import { addDays, dayNumber, duration, FIRST_DAY, fullDate, hours, inYear, mediumDate, monthDays, monthName, monthOf, MONTHS, shortDate, weekdayName, weekOf, weekStartOf, type DateKey } from '../../lib/dates';
import { cn, tintVar } from '../../ui/cn';
import { BarFigure, LineFigure, Shares } from '../../ui/charts';
import { Fact, Panel } from '../../ui/display';
import { Segmented } from '../../ui/forms';
import { Tip } from '../../ui/overlay';

/** The last weeks that lie inside the year, oldest first. */
function weeksBack(diary: Diary, n: number): DateKey[][] {
  const out: DateKey[][] = [];
  let at = weekStartOf(diary.today, diary.settings.weekStart);
  while (out.length < n && addDays(at, 6) >= FIRST_DAY) {
    out.unshift(weekOf(at, diary.settings.weekStart));
    at = addDays(at, -7);
  }
  return out;
}
const span = (w: DateKey[]) => {
  const inside = w.filter(inYear);
  return `${shortDate(inside[0]!)} to ${shortDate(inside.at(-1)!)}`;
};

export function Analytics() {
  const diary = useDiary();
  const s = diary.settings;
  const [track, setTrack] = useState<Topic['track']>('dsa');
  const weeks = useMemo(() => weeksBack(diary, 12), [diary]);
  const study = weeks.map((w) => ({ label: shortDate(w.find(inYear)!), full: span(w), values: { minutes: w.reduce((n, d) => n + diary.day(d).studyMinutes, 0) || null } }));
  const solved = weeks.map((w) => {
    const all = w.flatMap((d) => diary.day(d).problems).filter((p) => p.status === 'solved');
    return { label: shortDate(w.find(inYear)!), full: span(w), values: Object.fromEntries(LEVELS.map((l) => [l.id, all.filter((p) => p.difficulty === l.id).length || null])) };
  });
  const months = MONTHS.filter((m) => m <= monthOf(diary.today)).map((m) => {
    const days = monthDays(m).map((d) => diary.day(d));
    return { m, minutes: days.reduce((n, d) => n + d.studyMinutes, 0), solved: days.reduce((n, d) => n + d.problems.filter((p) => p.status === 'solved').length, 0), days: days.filter((d) => d.studyMinutes > 0 || d.problems.length).length };
  });
  const mocks = rows<'mock_interviews'>(diary.t.mock_interviews).slice().sort((a, b) => (a.date < b.date ? -1 : 1));
  const topics = topicsIn(diary, track);
  return (
    <div className="grid items-start gap-5 xl:grid-cols-2 [&>*]:min-w-0">
      <Panel i={1}>
        <BarFigure title="Study hours by week" explains="Finished study sessions plus focus time linked to a topic, over the last twelve weeks." data={study} series={[{ key: 'minutes', label: 'Study', tint: 'clay' }]} format={duration} axis={(n) => `${hours(n)}h`} unit="minutes" first="Week" target={{ value: s.weeklyStudyTarget, label: `Target ${hours(s.weeklyStudyTarget)} hours` }} dim={(p) => p.full === study.at(-1)?.full} empty="Plan a session or start the timer on a topic, and the weeks begin to fill." />
      </Panel>
      <Panel i={2}>
        <BarFigure title="Problems solved by week" explains="Every problem you marked as solved, split by difficulty." data={solved} series={LEVELS.map((l) => ({ key: l.id, label: l.label, tint: l.tint }))} stacked first="Week" target={{ value: s.weeklyProblemTarget, label: `Target ${s.weeklyProblemTarget}` }} empty="Log a problem in the DSA tab and it is counted here." />
      </Panel>
      <Panel i={3} title="Coding consistency" className="xl:col-span-2">
        <Consistency diary={diary} />
      </Panel>
      <Panel i={4} title="Subject mastery" note="Concepts ticked off in each topic. A topic marked as completed counts in full." actions={<Segmented size="sm" value={track} onChange={setTrack} label="Track" options={TRACKS} />}>
        <Shares label={`Mastery in ${TRACK[track].long}`} max={1} tint={TRACK[track].tint} items={topics.map((t) => ({ id: t.id, label: t.name, value: topicValue(t), text: `${Math.round(topicValue(t) * 100)}%` }))} />
      </Panel>
      <div className="grid gap-5">
        <Panel i={5} title={`${TRACK[track].label} at a glance`} note="How many topics stand at each stage today">
          <Shares label="Topics by stage" max={topics.length} tint={TRACK[track].tint} items={TOPIC_STATUS.slice().reverse().map((st) => ({ id: st.id, label: st.label, value: topics.filter((t) => t.status === st.id).length, text: plural(topics.filter((t) => t.status === st.id).length, 'topic') }))} />
        </Panel>
        <Panel i={6}>
          <LineFigure title="Mock performance" explains="The average of your four ratings in each mock interview, from 1 to 5." first="Mock" data={mocks.map((m) => ({ label: mediumDate(m.date).split(', ')[1]!, full: mediumDate(m.date), values: { average: Math.round(mockAverage(m) * 10) / 10 } }))} series={[{ key: 'average', label: 'Average', tint: 'rose' }]} ticks={[1, 2, 3, 4, 5]} height={170} empty="Record a mock interview and its rating appears here." />
        </Panel>
      </div>
      <Panel i={7} className="xl:col-span-2" title="Monthly growth" note="Month against month, from January to now">
        <div className="grid gap-8 md:grid-cols-3">
          <BarFigure title="Study time" explains="Hours in each month." data={months.map((x) => ({ label: monthName(x.m, 'short'), full: monthName(x.m), values: { n: x.minutes || null } }))} series={[{ key: 'n', label: 'Study', tint: 'clay' }]} format={duration} axis={(n) => `${hours(n)}h`} unit="minutes" first="Month" height={160} />
          <BarFigure title="Problems solved" explains="In each month." data={months.map((x) => ({ label: monthName(x.m, 'short'), full: monthName(x.m), values: { n: x.solved || null } }))} series={[{ key: 'n', label: 'Solved', tint: 'blue' }]} first="Month" height={160} />
          <BarFigure title="Days of preparation" explains="Days with study or problems." data={months.map((x) => ({ label: monthName(x.m, 'short'), full: monthName(x.m), values: { n: x.days || null } }))} series={[{ key: 'n', label: 'Days', tint: 'sage' }]} first="Month" height={160} />
        </div>
      </Panel>
    </div>
  );
}

/** Each square is a day; deeper means more problems. */
function Consistency({ diary }: { diary: Diary }) {
  const weeks = weeksBack(diary, 26);
  const days = Array.from({ length: 30 }, (_, i) => addDays(diary.today, -i)).filter(inYear);
  const active = days.filter((d) => diary.day(d).problems.length > 0).length;
  let run = 0;
  let best = 0;
  let current = 0;
  for (const d of weeks.flat().filter((d) => inYear(d) && d <= diary.today)) {
    run = diary.day(d).problems.length ? run + 1 : d === diary.today ? run : 0;
    best = Math.max(best, run);
    current = run;
  }
  const shade = (n: number) => (n === 0 ? 'var(--well-2)' : `color-mix(in oklab, ${tintVar('sage')} ${n === 1 ? 38 : n === 2 ? 60 : n <= 4 ? 80 : 100}%, transparent)`);
  return (
    <div className="grid items-center gap-x-12 gap-y-6 lg:grid-cols-[auto_1fr]">
      <div className="no-bar max-w-full overflow-x-auto pb-1">
        <div className="flex gap-1">
          <div className="grid grid-rows-7 gap-1 pr-1.5">
            {weeks[0]!.map((d, i) => (
              <span key={d} className="t-note h-4 text-[0.68rem] leading-4">
                {i % 2 ? weekdayName(d, 'short') : ''}
              </span>
            ))}
          </div>
          {weeks.map((w) => (
            <div key={w[0]} className="grid grid-rows-7 gap-1">
              {w.map((d) => {
                if (!inYear(d) || d > diary.today) return <span key={d} className="size-4" />;
                const p = diary.day(d).problems;
                const words = `${fullDate(d)}: ${p.length ? plural(p.length, 'problem') : 'no problems logged'}`;
                return (
                  <Tip key={d} label={words}>
                    <span tabIndex={dayNumber(d) === 1 || d === diary.today ? 0 : -1} role="img" aria-label={words} className={cn('size-4 rounded-[4px]', d === diary.today && 'ring-[1.5px] ring-ink')} style={{ background: shade(p.length) }} />
                  </Tip>
                );
              })}
            </div>
          ))}
        </div>
        <p className="t-note mt-3 flex items-center gap-1.5">
          None
          {[0, 1, 2, 3, 5].map((n) => (
            <span key={n} className="size-3 rounded-[3px]" style={{ background: shade(n) }} />
          ))}
          Five or more
        </p>
      </div>
      <dl className="grid grid-cols-3 gap-6">
        <Fact label="Last 30 days" value={active} unit={active === 1 ? 'day' : 'days'} detail="with a problem logged" />
        <Fact label="Current run" value={current} unit={current === 1 ? 'day' : 'days'} />
        <Fact label="Longest run" value={best} unit={best === 1 ? 'day' : 'days'} detail="in the last 26 weeks" />
      </dl>
    </div>
  );
}
