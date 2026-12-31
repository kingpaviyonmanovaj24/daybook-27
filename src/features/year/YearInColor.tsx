import { useDeferredValue, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ScoreEditor } from './ScoreEditor';
import { YearDots } from './YearDots';
import { MOODS } from '../../data/constants';
import { useDiary } from '../../logic/diary';
import { LENSES, type Lens } from '../../logic/score';
import { MONTH_NEEDS, yearStats } from '../../logic/year';
import { useClock } from '../../lib/clock';
import { hours, monthName } from '../../lib/dates';
import { Fact, PageHeader, Panel, Tray } from '../../ui/display';
import { Segmented } from '../../ui/forms';

/** The year as 365 dots. */
export default function YearInColor() {
  const diary = useDiary();
  const steady = useDeferredValue(diary);
  const [lens, setLens] = useState<Lens>('productivity');
  const [layout, setLayout] = useState<'year' | 'months'>('year');
  const begun = useClock((c) => c.season !== 'before');
  const stats = useMemo(() => yearStats(steady, begun), [steady, begun]);
  useEffect(() => {
    document.title = 'Year in Color \u00b7 DAYBOOK 2027';
  }, []);
  const notes = useMemo(() => Object.fromEntries(stats.months.map((m) => [m.month, m.active ? `${m.active} active${m.score === null ? '' : `, average ${m.score}`}` : ''])), [stats]);
  const about = LENSES.find((l) => l.id === lens)!;

  return (
    <>
      <PageHeader title="Year in Color" lead={begun ? 'One dot for every day. Together they show the shape of your year.' : 'One dot for every day. The first one fills in on January 1.'}>
        <Tray>
          <Segmented
            size="sm"
            value={layout}
            onChange={setLayout}
            label="Layout"
            className="!bg-transparent !p-0"
            options={[
              { id: 'year', label: 'Whole year' },
              { id: 'months', label: 'Month by month' },
            ]}
          />
        </Tray>
      </PageHeader>
      <Panel i={1}>
        <div className="mb-5 flex flex-wrap items-center justify-between gap-x-8 gap-y-3">
          <div className="no-bar -mx-1 max-w-full overflow-x-auto px-1">
            <Segmented size="sm" value={lens} onChange={setLens} options={LENSES} label="What the colours show" />
          </div>
          <p className="t-label max-w-md min-w-0">{about.explains}</p>
        </div>
        <YearDots key={layout} diary={steady} lens={lens} layout={layout} notes={notes} />
        <Legend lens={lens} levels={diary.settings.score.levels} />
      </Panel>

      <Panel className="mt-5" i={2} title="The year so far">
        <dl className="grid grid-cols-2 gap-x-6 gap-y-7 md:grid-cols-3 xl:grid-cols-6">
          <Fact label="Completed" value={stats.completion === null ? '\u2013' : `${Math.round(stats.completion * 100)}%`} detail={stats.planned ? `${stats.finished.toLocaleString('en-US')} of ${stats.planned.toLocaleString('en-US')} planned tasks and habits` : 'Planned tasks and habits that were finished'} />
          <Fact label="Active days" value={stats.active} detail={`of ${stats.elapsed} so far, with something recorded`} />
          <Fact label="Best streak" value={stats.streak.best} unit={stats.streak.best === 1 ? 'day' : 'days'} detail={stats.streak.current > 1 ? `${stats.streak.current} in a row right now. Rest never breaks it.` : 'Active days in a row. Rest never breaks it.'} />
          <Fact label="Focus" value={hours(stats.focusMinutes)} unit="hours" detail="All focused time this year" />
          <div className="min-w-0">
            <dt className="t-label">Most productive month</dt>
            <dd className="mt-1">
              <span className="font-serif text-[1.45rem] leading-none">{stats.bestMonth ? monthName(stats.bestMonth.month) : '\u2013'}</span>
              <span className="t-note mt-1.5 block">{stats.bestMonth ? `Average score ${stats.bestMonth.score}, the highest so far` : `Needs a month with ${MONTH_NEEDS} active days`}</span>
            </dd>
          </div>
          <Fact label="Consistency" value={stats.consistency === null ? '\u2013' : `${Math.round(stats.consistency * 100)}%`} detail={stats.rest ? `Active days, leaving out ${stats.rest} of rest` : 'Active days out of all days so far'} />
        </dl>
      </Panel>

      <div className="mt-5">
        <ScoreEditor i={3} />
      </div>
    </>
  );
}

const Key = ({ children, style, label }: { children?: ReactNode; style?: React.CSSProperties; label: string }) => (
  <li className="flex items-center gap-2">
    <span className="grid size-4 place-items-center" aria-hidden>
      <span className="block rounded-full" style={style}>
        {children}
      </span>
    </span>
    {label}
  </li>
);

export function Legend({ lens, levels }: { lens: Lens; levels: readonly number[] }) {
  const dot = (size: number, background: string) => ({ width: size, height: size, background });
  return (
    <ul className="t-note mt-6 flex flex-wrap gap-x-5 gap-y-2 border-t pt-4" aria-label="What the dots mean">
      {lens === 'mood' ? (
        MOODS.map((m) => <Key key={m.id} style={dot(14, m.tint)} label={m.label} />)
      ) : (
        <>
          <Key style={dot(15, 'var(--level-4)')} label={lens === 'productivity' ? 'Highly productive' : `${levels[2]}% and more`} />
          <Key style={dot(12.5, 'var(--level-3)')} label={lens === 'productivity' ? 'Good' : `from ${levels[1]}%`} />
          <Key style={dot(10.5, 'var(--level-2)')} label={lens === 'productivity' ? 'Moderate' : `from ${levels[0]}%`} />
          <Key style={dot(8.5, 'var(--level-1)')} label={lens === 'productivity' ? 'Low' : `below ${levels[0]}%`} />
        </>
      )}
      {lens === 'productivity' && <Key style={{ ...dot(15, 'var(--level-4)'), backgroundImage: 'radial-gradient(circle, var(--solid) 0 15%, transparent 18%)' }} label="Everything planned was done" />}
      <Key style={dot(6, 'var(--level-0)')} label="Nothing recorded" />
      <Key style={{ width: 9, height: 9, boxShadow: 'inset 0 0 0 2px var(--level-0)' }} label="Planned, left open" />
      <Key style={{ width: 11, height: 11, boxShadow: 'inset 0 0 0 2px var(--sage)' }} label="Rest" />
      <Key style={{ width: 16, height: 16, boxShadow: 'inset 0 0 0 2px var(--milestone)' }} label="Milestone" />
      <Key style={{ width: 3.5, height: 3.5, background: 'var(--ink-3)' }} label="Still ahead" />
    </ul>
  );
}
