import { useMemo, type ReactNode } from 'react';
import { Link } from 'react-router';
import { MoodFace, MoodPicker, WaterAdd } from './forms';
import { WaterGlass } from './WaterGlass';
import { EditWaterTarget } from './WaterTarget';
import { WellnessPanel } from './Wellness';
import { createNew } from '../capture/capture';
import { TargetPrompt } from '../today/SidePanels';
import { saveDay } from '../../logic/actions';
import { useDiary, type Day, type Diary } from '../../logic/diary';
import { describeNight } from '../../logic/insights';
import { rows } from '../../data/store';
import { EXERCISE, MOOD } from '../../data/constants';
import { addDays, dayNumber, duration, fullDate, inYear, mediumDate, weekdayName } from '../../lib/dates';
import { Button } from '../../ui/button';
import { cn, tintVar } from '../../ui/cn';
import { Bar, MoreLink, Panel } from '../../ui/display';
import { DraftText } from '../../ui/forms';
import { Tip } from '../../ui/overlay';

export function Overview() {
  const diary = useDiary();
  const day = diary.day(diary.today);
  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] [&>*]:min-w-0">
      <div className="grid gap-5">
        <TodayHealth day={day} diary={diary} />
        <SevenDays diary={diary} />
      </div>
      <div className="grid gap-5 md:max-xl:grid-cols-2">
        <WellnessPanel day={day} i={2} />
        <HealthNotes diary={diary} />
      </div>
    </div>
  );
}

function TodayHealth({ day, diary }: { day: Day; diary: Diary }) {
  const s = diary.settings;
  return (
    <Panel i={1} title="Today">
      <div className="grid gap-x-9 gap-y-7 md:grid-cols-2">
        <div className="flex items-center gap-6">
          <WaterGlass ml={day.water} target={s.waterTarget} size={150} />
          <div className="min-w-0 flex-1">
            <p className="t-label">Water</p>
            {s.waterTarget ? (
              <>
                <p className="mt-1">
                  <span className="t-figure text-[1.7rem] leading-none">{day.water.toLocaleString('en-US')}</span>
                  <span className="t-label ml-1.5">of {s.waterTarget.toLocaleString('en-US')} ml</span>
                </p>
                <Bar value={day.water / s.waterTarget} tint="blue" label="Water towards the target" className="mt-2.5" />
                <p className="t-note mt-1.5">
                  {Math.round((day.water / s.waterTarget) * 100)}%, {day.water >= s.waterTarget ? 'target reached' : `${(s.waterTarget - day.water).toLocaleString('en-US')} ml remaining`}
                </p>
                <EditWaterTarget className="mt-1 -ml-1.5" />
              </>
            ) : (
              <TargetPrompt water={day.water} />
            )}
            <div className="mt-4">
              <WaterAdd date={day.date} compact />
            </div>
          </div>
        </div>
        <div className="grid content-between gap-5">
          <Line label="Sleep" to="/health/sleep">
            {day.sleep ? (
              <>
                <span className="t-figure text-[1.35rem]">{duration(day.sleep.minutes)}</span>
                <span className="t-note block">{describeNight(day.sleep, s.timeFormat)}</span>
              </>
            ) : (
              <Button size="sm" className="mt-1" onClick={() => createNew('health', { date: day.date, what: 'sleep' })}>
                Log last night
              </Button>
            )}
          </Line>
          <Line label="Movement" to="/health/movement">
            {day.moves.length ? (
              <>
                <span className="t-figure text-[1.35rem]">{duration(day.moveMinutes)}</span>
                <span className="t-note block">{day.moves.map((m) => EXERCISE[m.type].label).join(', ')}</span>
              </>
            ) : (
              <Button size="sm" className="mt-1" onClick={() => createNew('health', { date: day.date, what: 'move' })}>
                Log a walk or a workout
              </Button>
            )}
          </Line>
        </div>
        <div className="border-t pt-5 md:col-span-2">
          <p className="t-label mb-2">How do you feel?</p>
          <MoodPicker date={day.date} />
        </div>
      </div>
    </Panel>
  );
}
const Line = ({ label, to, children }: { label: string; to: string; children: ReactNode }) => (
  <div className="border-b pb-4 last:border-b-0 last:pb-0">
    <p className="flex items-center justify-between">
      <span className="t-label">{label}</span>
      <MoreLink to={to}>Open</MoreLink>
    </p>
    {children}
  </div>
);

/** Consistency at a glance: a fuller dot means closer to the target, an empty one only that nothing was logged. */
function SevenDays({ diary }: { diary: Diary }) {
  const s = diary.settings;
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(diary.today, i - 6)).filter(inYear).map((d) => diary.day(d)), [diary]);
  const share = (n: number) => Math.max(0.12, Math.min(1, n));
  const LINES: { id: string; label: string; to: string; tint: string; of: (d: Day) => { v: number; say: string } | null }[] = [
    { id: 'water', label: 'Water', to: '/health/water', tint: 'blue', of: (d) => (d.water ? { v: share(d.water / (d.waterTarget ?? 2000)), say: `${d.water.toLocaleString('en-US')} ml` } : null) },
    { id: 'sleep', label: 'Sleep', to: '/health/sleep', tint: 'stone', of: (d) => (d.sleep ? { v: share(d.sleep.minutes / s.sleepTarget), say: duration(d.sleep.minutes) } : null) },
    { id: 'move', label: 'Movement', to: '/health/movement', tint: 'clay', of: (d) => (d.moveMinutes ? { v: share(d.moveMinutes / 30), say: duration(d.moveMinutes) } : null) },
    { id: 'well', label: 'Self-care', to: '/health', tint: 'sage', of: (d) => (d.note?.wellness.length ? { v: share(d.note.wellness.length / s.wellness.length), say: `${d.note.wellness.length} of ${s.wellness.length}` } : null) },
  ];
  return (
    <Panel i={3} title="The last seven days" note="A fuller dot is closer to your target. An empty one only means nothing was logged.">
      <table className="w-full table-fixed">
        <thead>
          <tr>
            <th className="w-24 sm:w-32">
              <span className="sr-only">Area</span>
            </th>
            {days.map((d) => (
              <th key={d.date} scope="col" className="pb-2 font-normal">
                <span className="t-note block">{weekdayName(d.date, 'short')}</span>
                <span className="t-figure text-[0.82rem]">{dayNumber(d.date)}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {LINES.map((l) => (
            <tr key={l.id}>
              <th scope="row" className="border-t py-1 text-left font-normal">
                {l.to === '/health' ? l.label : <Link to={l.to} className="rounded-md transition hover:text-accent">{l.label}</Link>}
              </th>
              {days.map((d) => {
                const v = l.of(d);
                const words = `${fullDate(d.date)}: ${v ? v.say : 'nothing logged'}`;
                return (
                  <td key={d.date} className="border-t py-1">
                    <Tip label={words}>
                      <span tabIndex={0} role="img" aria-label={words} className="mx-auto grid size-8 place-items-center rounded-full">
                        <span className={cn('rounded-full', !v && 'size-1.5 bg-ink-3/40')} style={v ? { width: 9 + 13 * v.v, height: 9 + 13 * v.v, background: tintVar(l.tint) } : undefined} />
                      </span>
                    </Tip>
                  </td>
                );
              })}
            </tr>
          ))}
          <tr>
            <th scope="row" className="border-t py-1 text-left font-normal">
              <Link to="/health/mood" className="rounded-md transition hover:text-accent">Mood</Link>
            </th>
            {days.map((d) => (
              <td key={d.date} className="border-t py-1">
                <Tip label={`${fullDate(d.date)}: ${d.mood ? MOOD[d.mood.mood].label : 'nothing logged'}`}>
                  <span tabIndex={0} role="img" aria-label={`${fullDate(d.date)}: ${d.mood ? MOOD[d.mood.mood].label : 'nothing logged'}`} className="mx-auto grid size-8 place-items-center rounded-full">
                    {d.mood ? <MoodFace mood={d.mood.mood} size={24} /> : <span className="size-1.5 rounded-full bg-ink-3/40" />}
                  </span>
                </Tip>
              </td>
            ))}
          </tr>
        </tbody>
      </table>
    </Panel>
  );
}

function HealthNotes({ diary }: { diary: Diary }) {
  const today = diary.today;
  const earlier = useMemo(() => rows<'day_notes'>(diary.t.day_notes).filter((n) => n.healthNote && n.date !== today).sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 6), [diary, today]);
  return (
    <Panel i={4} title="Health notes">
      <DraftText key={today} minRows={3} saved={diary.day(today).note?.healthNote ?? ''} onSave={(healthNote) => saveDay(today, { healthNote })} placeholder="How your body feels, what you ate, anything a doctor might ask about" aria-label="Health note for today" />
      {earlier.length > 0 && (
        <ul className="mt-4 space-y-3 border-t pt-4">
          {earlier.map((n) => (
            <li key={n.id}>
              <Link to={`/today/${n.date}`} className="t-note rounded-md hover:text-ink">
                {mediumDate(n.date)}
              </Link>
              <p className="text-[0.92rem] whitespace-pre-line">{n.healthNote}</p>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
