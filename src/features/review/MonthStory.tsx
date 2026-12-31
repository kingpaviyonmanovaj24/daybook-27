import { Award, RefreshCw } from 'lucide-react';
import { useEffect, useMemo, type ReactNode } from 'react';
import { Link } from 'react-router';
import { Reflection } from './Reflection';
import { useCovered } from '../journal/lock';
import type { Diary } from '../../logic/diary';
import { badgesOf, differs, monthStats, openedMonth, refreshMonth, statsOf, type MonthStats } from '../../logic/month';
import { EXERCISE, MOOD } from '../../data/constants';
import type { MonthlyReview } from '../../data/types';
import { local } from '../../lib/clock';
import { dayNumber, duration, fullDate, mediumDate, monthEnd, monthName, plainDate } from '../../lib/dates';
import { Button } from '../../ui/button';
import { BarFigure, LineFigure, Shares } from '../../ui/charts';
import { cn, step, tintVar } from '../../ui/cn';
import { Panel } from '../../ui/display';
import { Photo } from '../../ui/photo';
import { toast } from '../../ui/toast';

const litres = (n: number) => `${(n / 1000).toFixed(1).replace(/\.0$/, '')} L`;
const percent = (v: number | null) => (v === null ? '–' : `${Math.round(v * 100)}%`);
const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;

/** A month, looked back on. The figures are kept as they were written; the reflections are for the person who lived it. */
export function MonthStory({ diary, review, children }: { diary: Diary; review: MonthlyReview; children: ReactNode }) {
  const s = statsOf(review);
  const { month } = review;
  const covered = useCovered();
  useEffect(() => openedMonth(review), [review]);
  // records can still be added to a month that is over; the review only takes them in when asked
  const changed = useMemo(() => differs(monthStats(diary, month), s), [diary, month, s]);
  const badges = badgesOf(s);
  const data = (pick: (d: MonthStats['daily'][number]) => Record<string, number | null>) => s.daily.map((d) => ({ label: String(dayNumber(d.date)), full: fullDate(d.date), values: pick(d) }));
  const p = s.personal;
  return (
    <article className="grid gap-5">
      <header className="rise pt-2 pb-4 text-sky-ink">
        <h2 className="max-w-[16ch] font-serif text-[clamp(2.4rem,1.4rem+4.4vw,4.8rem)] leading-[1.02] font-medium tracking-[-0.03em]">
          {monthName(month)} 2027 <span className="block italic opacity-90">A Month of Becoming.</span>
        </h2>
        <p className="mt-5 max-w-xl text-[1.05rem] leading-relaxed text-sky-ink-2">
          Something was recorded on {s.active} of its {s.days} days. Every figure here was counted from those records; a dash means nothing was logged, which is not the same as zero.
        </p>
      </header>

      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <Big i={1} label="Tasks completed" value={s.tasks ? s.tasks.completed : null} detail={s.tasks ? `of ${s.tasks.planned} planned` : 'None planned'} />
        <Big i={2} label="Habits kept" value={s.habits ? percent(s.habits.rate) : null} detail={s.habits ? `${s.habits.list.reduce((n, h) => n + h.done, 0)} of ${s.habits.list.reduce((n, h) => n + h.scheduled, 0)}` : 'None tracked'} />
        <Big i={3} label="Focused" value={s.focus ? duration(s.focus.minutes) : null} detail={s.focus ? `${plural(s.focus.sessions, 'finished session')}` : 'No sessions logged'} />
        <Big i={4} label="Journal pages" value={p.pages || null} detail={p.pages ? plural(p.words, 'word') : 'No pages written'} />
      </div>

      {badges.length > 0 && (
        <Panel i={3} title="Earned this month">
          <ul className="flex flex-wrap gap-3">
            {badges.map((b) => (
              <li key={b.id} className="flex items-center gap-3 rounded-[16px] border py-2.5 pr-5 pl-3" style={{ background: `color-mix(in oklab, ${tintVar(b.tint)} 13%, transparent)` }}>
                <span className="grid size-10 place-items-center rounded-full" style={{ background: `color-mix(in oklab, ${tintVar(b.tint)} 30%, transparent)` }}>
                  <Award size={19} strokeWidth={1.6} aria-hidden />
                </span>
                <span className="leading-tight">
                  <span className="block font-serif text-[1.02rem]">{b.title}</span>
                  <span className="t-note">{b.why}</span>
                </span>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <div className="grid items-start gap-5 lg:grid-cols-2 [&>*]:min-w-0">
        <Panel i={4}>
          <BarFigure title="Productivity" explains="Tasks finished and left open on each day." stacked data={data((d) => ({ done: d.done, open: d.open }))} series={[{ key: 'done', label: 'Finished', tint: 'sage' }, { key: 'open', label: 'Not finished', tint: 'stone' }]} empty="No tasks were planned this month." />
          <Lines
            rows={[
              ['Completed', s.tasks?.completed],
              ['Pending', s.tasks?.pending],
              ['Skipped', s.tasks?.skipped],
              ['Average completed each day', s.tasks && percent(s.tasks.dailyRate)],
              ['Most productive day', s.tasks?.best && `${mediumDate(s.tasks.best.date)}, ${plural(s.tasks.best.done, 'task')}`],
            ]}
          />
        </Panel>
        <Panel i={5}>
          <LineFigure title="The rhythm of the month" explains="Your activity score, day by day. Days without a record leave a gap." data={data((d) => ({ score: d.score }))} series={[{ key: 'score', label: 'Activity score', tint: 'amber' }]} domain={[0, 100]} />
          <Lines
            rows={[
              ['Average score', s.score],
              ['Total focus time', s.focus && duration(s.focus.minutes)],
              ['Pomodoro sessions finished', s.focus?.sessions],
              ['Most focused day', s.focus?.best && `${mediumDate(s.focus.best.date)}, ${duration(s.focus.best.minutes)}`],
            ]}
          />
        </Panel>
        <Panel i={5}>
          <BarFigure title="Health" explains="Water on each day, in litres." data={data((d) => ({ ml: d.water }))} series={[{ key: 'ml', label: 'Water', tint: 'blue' }]} format={(n) => `${n.toLocaleString('en-US')} ml`} axis={litres} empty="No water was logged this month." />
          <Lines
            rows={[
              ['Total water', s.water && litres(s.water.total)],
              ['Average on logged days', s.water && litres(s.water.average)],
              ['Days the target was reached', s.water && (s.water.met === null ? 'No target set' : `${s.water.met} of ${plural(s.water.logged, 'logged day')}`)],
              ['Average sleep', s.sleep && `${duration(s.sleep.average)}, from ${plural(s.sleep.nights, 'night')}`],
              ['Exercise', s.exercise && `${EXERCISE[s.exercise.kinds[0]!.type].label}${s.exercise.kinds.length > 1 ? ' and more' : ''}, ${duration(s.exercise.minutes)} on ${plural(s.exercise.days, 'day')}${s.exercise.km ? `, ${s.exercise.km} km` : ''}`],
            ]}
          />
        </Panel>
        <Panel i={6} title="Habits" note={s.habits ? 'Completed out of scheduled' : undefined}>
          {s.habits ? (
            <>
              <Shares label="Habit completion" max={1} items={s.habits.list.filter((h) => h.rate !== null).map((h) => ({ id: h.id, label: h.name, value: h.rate!, text: `${percent(h.rate)} (${h.done} of ${h.scheduled})`, tint: h.color }))} />
              <Lines
                rows={[
                  ['Best streak', s.habits.streak && `${s.habits.streak.name}, ${plural(s.habits.streak.run, s.habits.streak.unit)}`],
                  ['Most consistent', s.habits.steady],
                  ['Could use some care', s.habits.attention],
                ].filter((r) => r[0] !== 'Could use some care' || r[1]) as Row[]}
              />
            </>
          ) : (
            <p className="t-label">No habits were scheduled this month.</p>
          )}
        </Panel>
        <Panel i={6} title="Placement preparation">
          {s.placement ? (
          <Lines
            first
            rows={[
              ['Study time', s.placement && (s.placement.minutes ? duration(s.placement.minutes) : '0m')],
              ['DSA problems solved', s.placement?.solved],
              ['Topics completed', s.placement && (s.placement.topics.length ? s.placement.topics.join(', ') : 0)],
              ['Coding sessions', s.placement?.coding],
              ['Projects progressed', s.placement && (s.placement.projects.length ? s.placement.projects.join(', ') : 0)],
              ['Mock interviews', s.placement?.mocks],
            ]}
          />
          ) : (
            <p className="t-label">Nothing was logged for placement preparation this month.</p>
          )}
        </Panel>
        <Panel i={7} title="Moods">
          {p.moods.length ? <Shares label="Days with each mood" items={[...p.moods].sort((a, b) => b.days - a.days).map((m) => ({ id: m.mood, label: MOOD[m.mood].label, value: m.days, text: plural(m.days, 'day'), tint: MOOD[m.mood].tint }))} /> : <p className="t-label">No moods were chosen this month.</p>}
        </Panel>
      </div>

      {(p.moments.length > 0 || p.achievements.length > 0 || p.photos.length > 0) && (
        <Panel i={7} title="Worth remembering">
          {p.photos.length > 0 && !covered && (
            <ul className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {p.photos.map((id, i) => (
                <li key={id} className={cn('aspect-square overflow-hidden rounded-[14px]', i === 0 && 'col-span-2 row-span-2')}>
                  <Photo id={id} alt="" className="size-full object-cover" />
                </li>
              ))}
            </ul>
          )}
          <ul className="grid gap-x-8 gap-y-2 sm:grid-cols-2">
            {[...p.achievements.map((a) => ({ ...a, what: 'Reached' })), ...(covered ? [] : p.moments.map((m) => ({ ...m, what: 'A moment' })))].map((x, i) => (
              <li key={i} className="flex items-baseline gap-3 border-b pb-2">
                <span className="t-note w-14 shrink-0">{plainDate(x.date).replace(/^(\w{3})\w*/, '$1')}</span>
                <span className="min-w-0 flex-1 font-serif text-[1.03rem]">{x.title}</span>
                <span className="t-note">{x.what}</span>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <Reflection span="monthly" at={month} title={`${monthName(month)}, in my own words`} date={monthEnd(month)} i={7} />

      <p className="glass rise px-6 py-9 text-center font-serif text-[clamp(1.3rem,1rem+1.4vw,2rem)] leading-snug italic" style={step(8)}>
        Every month tells a story. This was yours.
      </p>

      <div className="glass rise px-6 py-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="t-note max-w-prose leading-relaxed">
            Written on {plainDate(local(review.createdAt).key)}, and kept as it was.{changed && ` Some records of ${monthName(month)} have changed since.`}
          </p>
          <div className="flex flex-wrap gap-2">
            {changed && (
              <Button size="sm" icon={RefreshCw} onClick={() => (refreshMonth(diary, review), toast('The figures are up to date', { kind: 'done', detail: 'Your own words were not touched.' }))}>
                Update the figures
              </Button>
            )}
            <Link to="/review/history" className="inline-flex h-8 items-center rounded-control bg-well px-3 text-[0.86rem] transition hover:bg-well-2">
              All reviews
            </Link>
          </div>
        </div>
      </div>
      {children}
    </article>
  );
}

type Row = [label: string, value: ReactNode | null | undefined];
const Lines = ({ rows, first }: { rows: Row[]; first?: boolean }) => (
  <dl className={cn('divide-y', !first && 'mt-5 border-t')}>
    {rows.map(([label, value]) => (
      <div key={label} className="flex items-baseline justify-between gap-5 py-2.5">
        <dt className="text-ink-2">{label}</dt>
        <dd className="t-figure text-right text-[0.98rem]">{value === null || value === undefined ? <span className="font-sans text-[0.86rem] tracking-normal text-ink-3">– not recorded</span> : value}</dd>
      </div>
    ))}
  </dl>
);
function Big({ label, value, detail, i }: { label: string; value: ReactNode | null; detail: string; i: number }) {
  return (
    <section className="glass rise px-6 py-6" style={step(i)}>
      <p className="t-label">{label}</p>
      <p className="t-figure mt-2 text-[clamp(2rem,1.5rem+1.3vw,2.75rem)] leading-none whitespace-nowrap">{value ?? '–'}</p>
      <p className="t-note mt-2.5">{detail}</p>
    </section>
  );
}
