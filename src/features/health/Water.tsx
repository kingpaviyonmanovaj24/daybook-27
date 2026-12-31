import { Trash2 } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { ml, WaterAdd } from './forms';
import { WaterGlass } from './WaterGlass';
import { EditWaterTarget, WaterTargetForm } from './WaterTarget';
import { ONLY_OPEN, WaterNudge } from '../reminders/nudges';
import { TargetPrompt } from '../today/SidePanels';
import { useDiary, type Day } from '../../logic/diary';
import { summarise } from '../../logic/insights';
import { remove, saveSettings } from '../../data/store';
import { clockTime, dayNumber, fullDate, inYear, monthDays, monthOf, relativeDay, toMinutes, weekdayName, weekOf, type DateKey } from '../../lib/dates';
import { IconButton } from '../../ui/button';
import { BarFigure } from '../../ui/charts';
import { DateField, PeriodNav } from '../../ui/dates';
import { Bar, Count, Fact, Panel } from '../../ui/display';
import { Field, NumberInput } from '../../ui/forms';
import { toastUndo } from '../../ui/toast';

const litres = (n: number) => `${(n / 1000).toFixed(n % 1000 ? 1 : 0)} L`;
const SERIES = [{ key: 'ml', label: 'Water', tint: 'blue' }];

export function Water() {
  const diary = useDiary();
  const s = diary.settings;
  const [date, setDate] = useState<DateKey>(diary.today);
  const [week, setWeek] = useState<DateKey>(diary.today);
  const [month, setMonth] = useState<DateKey>(diary.today);
  const day = diary.day(date);
  const target = s.waterTarget ? { value: s.waterTarget, label: `Target ${litres(s.waterTarget)}` } : null;
  const bars = (days: DateKey[], label: (d: DateKey) => string) => days.map((d) => ({ label: label(d), full: fullDate(d), values: { ml: d > diary.today ? null : diary.day(d).water || null } }));
  const weekly = useMemo(() => bars(weekOf(week, s.weekStart).filter(inYear), (d) => weekdayName(d, 'short')), [diary, week, s.weekStart]);
  const monthly = useMemo(() => bars(monthDays(monthOf(month)), (d) => String(dayNumber(d))), [diary, month]);
  const totals = useMemo(() => summarise(diary, monthDays(monthOf(month))), [diary, month]);
  const hourly = useMemo(() => {
    const out = Array.from({ length: 24 }, (_, h) => ({ label: s.timeFormat === '24h' ? `${String(h).padStart(2, '0')}` : `${h % 12 || 12}${h < 12 ? 'a' : 'p'}`, full: `${clockTime(`${String(h).padStart(2, '0')}:00`, s.timeFormat)} onwards`, values: { ml: null as number | null } }));
    for (const w of day.waterLogs) {
      const slot = out[Math.floor(toMinutes(w.time) / 60)]!;
      slot.values.ml = (slot.values.ml ?? 0) + w.ml;
    }
    // the night is left out unless something was logged in it
    const first = Math.min(6, ...day.waterLogs.map((w) => Math.floor(toMinutes(w.time) / 60)));
    return out.slice(first);
  }, [day, s.timeFormat]);
  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)] [&>*]:min-w-0">
      <div className="grid gap-5">
        <Panel i={1} title={relativeDay(date, diary.today)} actions={<DateField value={date} max={diary.today} onChange={(d) => d && setDate(d)} label="Day" quick={false} className="!h-9 !w-auto" />}>
          <div className="flex items-center gap-7 max-sm:gap-5">
            <WaterGlass key={date} ml={day.water} target={day.waterTarget} size={236} />
            <div className="min-w-0 flex-1">
              <p className="t-figure text-[2.7rem] leading-none max-sm:text-[2.1rem]">
                <Count value={day.water} />
              </p>
              <p className="t-label mt-1.5">millilitres consumed</p>
              {day.waterTarget ? (
                <>
                  <Bar value={day.water / day.waterTarget} tint="blue" label="Water towards the target" className="mt-4" thick />
                  <dl className="mt-3 space-y-1 text-[0.9rem]">
                    <Split label="Progress">{Math.round((day.water / day.waterTarget) * 100)}%</Split>
                    <Split label="Remaining">{day.water >= day.waterTarget ? 'Target reached' : ml(day.waterTarget - day.water)}</Split>
                    <Split label="Target">{ml(day.waterTarget)}</Split>
                  </dl>
                  <EditWaterTarget className="mt-2 -ml-1.5" />
                </>
              ) : (
                <div className="mt-4">
                  <TargetPrompt water={0} />
                </div>
              )}
            </div>
          </div>
          <div className="mt-6">
            <WaterAdd date={date} />
          </div>
          <Drinks day={day} />
        </Panel>
        <WaterPlan />
      </div>
      <div className="grid gap-5">
        <Panel i={2}>
          <BarFigure title="The week" explains="Everything you drank each day, in litres." data={weekly} series={SERIES} format={ml} axis={litres} target={target} dim={(p) => p.full === fullDate(diary.today)} actions={<PeriodNav span="week" at={week} onGo={setWeek} />} empty="No water logged this week yet. One tap on a glass is enough." />
        </Panel>
        <Panel i={3}>
          <BarFigure title="Through the day" explains={`When you drank ${date === diary.today ? 'today' : `on ${fullDate(date)}`}, hour by hour.`} data={hourly} series={SERIES} format={ml} first="Hour" height={150} empty="The day starts filling in with the first glass." />
        </Panel>
        <Panel i={4}>
          <BarFigure title="The month" explains="Each day of the month against your target." data={monthly} series={SERIES} format={ml} axis={litres} target={target} height={170} actions={<PeriodNav span="month" at={month} onGo={setMonth} />} />
          <dl className="mt-5 grid grid-cols-3 gap-5 border-t pt-5">
            <Fact label="Days logged" value={totals.water.logged} />
            <Fact label="Average" value={totals.water.logged ? litres(totals.water.average) : '\u2013'} detail="on logged days" />
            <Fact label="Target met" value={s.waterTarget ? totals.water.met : '\u2013'} detail={s.waterTarget ? (totals.water.met === 1 ? 'day' : 'days') : 'Set a target first'} />
          </dl>
        </Panel>
      </div>
    </div>
  );
}

const Split = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="flex justify-between gap-3">
    <dt className="text-ink-2">{label}</dt>
    <dd className="t-figure text-right">{children}</dd>
  </div>
);

function Drinks({ day }: { day: Day }) {
  const diary = useDiary();
  if (!day.waterLogs.length) return null;
  return (
    <ul className="thin-bar mt-5 max-h-56 overflow-y-auto border-t pt-2">
      {day.waterLogs
        .slice()
        .reverse()
        .map((w) => (
          <li key={w.id} className="flex items-center gap-4 py-1">
            <span className="t-figure w-20 text-[0.86rem] text-ink-2">{clockTime(w.time, diary.settings.timeFormat)}</span>
            <span className="t-figure flex-1">{ml(w.ml)}</span>
            <IconButton icon={Trash2} label={`Remove ${ml(w.ml)} at ${clockTime(w.time, diary.settings.timeFormat)}`} onClick={() => toastUndo(`${ml(w.ml)} removed`, remove('water_logs', w.id))} />
          </li>
        ))}
    </ul>
  );
}

function WaterPlan() {
  const { settings: s } = useDiary();
  return (
    <Panel i={5} title="Your target">
      <div className="grid gap-4">
        <Field label="Each day" group>
          <WaterTargetForm key={s.waterTarget} />
        </Field>
        <Field label="One-tap glasses" group>
          <span className="grid grid-cols-3 gap-2">
            {s.waterSizes.map((n, i) => (
              <NumberInput key={i} value={n} onChange={(v) => v >= 10 && saveSettings({ waterSizes: s.waterSizes.map((x, k) => (k === i ? Math.round(v) : x)) })} min={10} max={3000} step={50} suffix="ml" label={`Glass ${i + 1}`} />
            ))}
          </span>
        </Field>
        <div className="border-t pt-3">
          <WaterNudge />
          <p className="t-note mt-1">{ONLY_OPEN}</p>
        </div>
      </div>
    </Panel>
  );
}
