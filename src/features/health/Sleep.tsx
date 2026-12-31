import { Pencil, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { SleepForm } from './forms';
import { clockOf, nightSpan, QUALITY, SleepWeek } from './SleepWeek';
import { Nudge, ONLY_OPEN } from '../reminders/nudges';
import { useDiary, type Diary } from '../../logic/diary';
import { describeNight, sleepSpread, steadiness, summarise } from '../../logic/insights';
import { remove, rows, saveSettings } from '../../data/store';
import type { SleepLog } from '../../data/types';
import { addDays, dayNumber, duration, fullDate, inYear, mediumDate, monthDays, monthOf, range, type DateKey } from '../../lib/dates';
import { IconButton } from '../../ui/button';
import { LineFigure } from '../../ui/charts';
import { PeriodNav } from '../../ui/dates';
import { Fact, Fold, Panel } from '../../ui/display';
import { Field, Stepper } from '../../ui/forms';
import { Tip } from '../../ui/overlay';
import { toastUndo } from '../../ui/toast';

const average = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length;

export function Sleep() {
  const diary = useDiary();
  const s = diary.settings;
  const [week, setWeek] = useState<DateKey>(diary.today);
  const [month, setMonth] = useState<DateKey>(diary.today);
  const [editing, setEditing] = useState<DateKey>(diary.today);
  const at = (n: number) => clockOf(n, s.timeFormat);
  const monthly = useMemo(() => monthDays(monthOf(month)).map((d) => ({ label: String(dayNumber(d)), full: fullDate(d), values: { slept: d <= diary.today ? (diary.day(d).sleep?.minutes ?? null) : null } })), [diary, month]);
  const recent = useMemo(() => summarise(diary, range(addDays(diary.today, -13), diary.today).filter(inYear)), [diary]);
  const logs = recent.sleep.nights;
  const spread = sleepSpread(logs);

  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)] [&>*]:min-w-0">
      <div className="grid gap-5">
        <Panel i={1} title="Log a night" note={editing === diary.today ? 'It belongs to the morning you wake up.' : `Editing the night before ${fullDate(editing)}.`} id="night">
          <SleepForm key={editing} date={editing} onSaved={() => setEditing(diary.today)} />
        </Panel>
        <Panel i={4} title="Your rhythm">
          <div className="grid gap-4">
            <Field label="Sleep you aim for" group>
              <Stepper value={s.sleepTarget} onChange={(sleepTarget) => saveSettings({ sleepTarget })} min={240} max={720} step={15} label="Hours of sleep you aim for" format={duration} />
            </Field>
            <div className="border-t pt-2">
              <Nudge id="bedtime" />
              <Nudge id="wake" />
              <p className="t-note mt-1.5">{ONLY_OPEN}</p>
            </div>
          </div>
        </Panel>
      </div>
      <div className="grid gap-5">
        <Panel i={2} title="The last two weeks">
          <dl className="grid grid-cols-2 gap-x-6 gap-y-6 sm:grid-cols-4">
            <Fact label="Average night" value={logs.length ? duration(average(logs.map((n) => n.minutes))) : '\u2013'} detail={`${logs.length} ${logs.length === 1 ? 'night' : 'nights'} logged`} />
            <Fact label="To bed, usually" value={logs.length ? at(average(logs.map((n) => nightSpan(n)[0]))) : '\u2013'} />
            <Fact label="Awake, usually" value={logs.length ? at(average(logs.map((n) => nightSpan(n)[1]))) : '\u2013'} />
            <div>
              <dt className="t-label">Consistency</dt>
              <dd className="mt-1">
                <span className="font-serif text-[1.3rem] leading-tight">{steadiness(spread)}</span>
                {spread !== null && (
                  <Tip label="How far the middle of each night strays from your usual middle, on average">
                    <span tabIndex={0} className="t-note mt-1.5 block w-fit underline decoration-dotted underline-offset-4">
                      within about {duration(spread)}
                    </span>
                  </Tip>
                )}
              </dd>
            </div>
          </dl>
        </Panel>
        <Panel i={3}>
          <SleepWeek diary={diary} at={week} title="The week" actions={<PeriodNav span="week" at={week} onGo={setWeek} />} />
        </Panel>
        <Panel i={5}>
          <LineFigure title="The month" explains="Hours asleep each night, as you logged them. Nights without a record are left open." data={monthly} series={[{ key: 'slept', label: 'Asleep', tint: 'blue' }]} format={duration} unit="minutes" near axis={(n) => `${Math.round(n / 6) / 10}h`} target={{ value: s.sleepTarget, label: `Aim ${duration(s.sleepTarget)}` }} height={180} actions={<PeriodNav span="month" at={month} onGo={setMonth} />} />
          <p className="t-note mt-4">Daybook works from the times you enter. It cannot measure sleep stages, and does not pretend to.</p>
        </Panel>
        <Nights
          diary={diary}
          onEdit={(d) => {
            setEditing(d);
            document.getElementById('night')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }}
        />
      </div>
    </div>
  );
}

function Nights({ diary, onEdit }: { diary: Diary; onEdit: (d: DateKey) => void }) {
  const all = useMemo(() => rows<'sleep_logs'>(diary.t.sleep_logs).slice().sort((a, b) => (a.date < b.date ? 1 : -1)), [diary]);
  if (!all.length) return null;
  const line = (n: SleepLog) => (
    <li key={n.id} className="flex items-center gap-4 py-2">
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-baseline gap-x-3">
          <span className="w-28">{mediumDate(n.date)}</span>
          <span className="t-figure">{duration(n.minutes)}</span>
          <span className="t-note">{describeNight(n, diary.settings.timeFormat)}</span>
        </p>
        {(n.quality > 0 || n.notes) && (
          <p className="t-note truncate">
            {n.quality > 0 && QUALITY[n.quality]}
            {n.quality > 0 && n.notes && '. '}
            {n.notes}
          </p>
        )}
      </div>
      <IconButton icon={Pencil} label={`Edit the night of ${mediumDate(n.date)}`} onClick={() => onEdit(n.date)} />
      <IconButton icon={Trash2} label={`Remove the night of ${mediumDate(n.date)}`} onClick={() => toastUndo('Night removed', remove('sleep_logs', n.id))} />
    </li>
  );
  return (
    <Panel i={6} title="Every night so far">
      <ul className="-my-2 divide-y">{all.slice(0, 5).map(line)}</ul>
      {all.length > 5 && (
        <div className="mt-3">
          <Fold summary={`${all.length - 5} earlier`}>
            <ul className="thin-bar max-h-96 divide-y overflow-y-auto">{all.slice(5).map(line)}</ul>
          </Fold>
        </div>
      )}
    </Panel>
  );
}
