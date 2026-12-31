import { Flag, Maximize2, Minimize2, Pause, Play, RotateCcw, Save, Timer as TimerIcon, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { SecondsArc } from './Arc';
import { lapWatch, pauseWatch, resetWatch, startWatch, stopwatchParts, useWatch, watchTime } from './timer';
import { setRoom, useRoom } from '../../app/room';
import { put, remove, useRows, useSettings } from '../../data/store';
import type { StopwatchSession } from '../../data/types';
import { clock, useClock } from '../../lib/clock';
import { clockTime, mediumDate } from '../../lib/dates';
import { Button, IconButton } from '../../ui/button';
import { cn, step } from '../../ui/cn';
import { Empty, Panel } from '../../ui/display';
import { Input, Switch } from '../../ui/forms';
import { ask } from '../../ui/overlay';
import { toast, toastUndo } from '../../ui/toast';

const written = (ms: number) => stopwatchParts(ms).join('.');
const toggle = () => (useWatch.getState().status === 'running' ? pauseWatch() : startWatch());

export function Stopwatch() {
  const w = useWatch();
  const quiet = useRoom((r) => r.quiet);
  useClock((c) => (w.status === 'running' ? c.second : 0));
  const total = watchTime(w);
  const running = w.status === 'running';
  useEffect(() => {
    document.title = `Stopwatch${w.status === 'idle' ? '' : ` ${w.status}`} \u00b7 DAYBOOK 2027`;
  }, [w.status]);
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      const el = e.target instanceof HTMLElement ? e.target : null;
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || el?.closest('input, textarea, select, button, a, [contenteditable], [role=dialog]')) return;
      if (e.key === ' ') {
        e.preventDefault();
        toggle();
      } else if (e.key === 'l' && useWatch.getState().status === 'running') lapWatch();
    };
    addEventListener('keydown', keys);
    return () => removeEventListener('keydown', keys);
  }, []);
  const reset = async () => {
    if (total > 5000 && !(await ask({ title: 'Clear the stopwatch?', body: `${written(total)} will not be saved.`, confirm: 'Clear it', danger: true }))) return;
    resetWatch();
  };
  return (
    <>
      <section aria-label="Stopwatch" className={cn('glass rise relative overflow-hidden px-5 pt-5 pb-8 sm:px-8', quiet && 'mx-auto mt-[8vh] max-w-[62rem]')} style={step(1)}>
        <div className="flex justify-end">
          <IconButton icon={quiet ? Minimize2 : Maximize2} label={quiet ? 'Bring everything back (Esc)' : 'Only the stopwatch'} onClick={() => setRoom({ quiet: !quiet, alone: !quiet })} />
        </div>
        <div className="relative mx-auto mt-1 max-w-[56rem]">
          <SecondsArc second={w.status === 'idle' ? -1 : Math.floor(total / 1000) % 60} tint="blue" />
          <div className="absolute inset-x-0 bottom-[17%] text-center">
            <Readout dim={w.status === 'paused'} />
          </div>
        </div>
        <div className="mt-6 flex items-center justify-center gap-3">
          <IconButton icon={RotateCcw} label="Reset" disabled={w.status === 'idle'} onClick={() => void reset()} />
          <Button variant="primary" size="lg" icon={running ? Pause : Play} onClick={toggle} className="min-w-40">
            {running ? 'Pause' : w.status === 'paused' ? 'Resume' : 'Start'}
          </Button>
          <IconButton icon={Flag} label="Lap (L)" disabled={!running} onClick={lapWatch} />
        </div>
        <p className="t-note mt-5 text-center max-lg:hidden">Space starts and pauses. L marks a lap.</p>
        {w.status === 'paused' && <Keep key={w.startedAt} total={total} />}
      </section>
      {!quiet && (
        <div className="mt-5 grid items-start gap-5 lg:grid-cols-2 [&>*]:min-w-0">
          <Laps laps={w.laps} total={total} running={w.status !== 'idle'} />
          <History />
        </div>
      )}
    </>
  );
}

/** Written straight to the page on every frame, so nothing else has to be drawn again. */
function Readout({ dim }: { dim: boolean }) {
  const big = useRef<HTMLSpanElement>(null);
  const small = useRef<HTMLSpanElement>(null);
  const w = useWatch();
  useEffect(() => {
    let frame = 0;
    const draw = () => {
      const [a, b] = stopwatchParts(watchTime(useWatch.getState()));
      if (big.current) big.current.textContent = a;
      if (small.current) small.current.textContent = `.${b}`;
      if (useWatch.getState().status === 'running') frame = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(frame);
  }, [w]);
  return (
    <p role="timer" aria-live="off" className={cn('t-figure leading-[0.95] font-light transition-opacity duration-500', dim && 'opacity-60')}>
      <span ref={big} className="text-[clamp(3.1rem,12.5vw,8rem)]">
        00:00
      </span>
      <span ref={small} className="text-[clamp(1.3rem,4.6vw,3rem)] text-ink-2">
        .000
      </span>
    </p>
  );
}

function Keep({ total }: { total: number }) {
  const [label, setLabel] = useState('');
  const [counts, setCounts] = useState(false);
  const save = () => {
    const w = useWatch.getState();
    put('stopwatch_sessions', { date: clock().today, startedAt: w.startedAt!, ms: Math.round(total), laps: w.laps.map(Math.round), label: label.trim(), countsAsFocus: counts });
    resetWatch();
    toast('Kept in the history', { kind: 'done', detail: counts ? 'It counts towards today\u2019s focus.' : undefined });
  };
  return (
    <form
      className="mx-auto mt-6 flex max-w-2xl flex-wrap items-center gap-x-4 gap-y-3 rounded-well bg-well px-4 py-3"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <Input value={label} maxLength={120} onChange={(e) => setLabel(e.target.value)} placeholder="What was it?" aria-label="Name for this time" className="!w-auto min-w-40 flex-1 !bg-transparent" />
      <label className="flex items-center gap-2.5 text-[0.9rem]">
        <Switch checked={counts} onChange={setCounts} label="Count it as focus" /> Count it as focus
      </label>
      <Button type="submit" size="sm" variant="primary" icon={Save}>
        Keep it
      </Button>
    </form>
  );
}

function Laps({ laps, total, running }: { laps: number[]; total: number; running: boolean }) {
  const each = laps.map((t, i) => t - (laps[i - 1] ?? 0));
  const fast = each.length > 1 ? each.indexOf(Math.min(...each)) : -1;
  const slow = each.length > 1 ? each.indexOf(Math.max(...each)) : -1;
  return (
    <Panel i={2} title="Laps">
      {!running || !laps.length ? (
        <Empty small icon={Flag} title="No laps yet">
          Mark one while the stopwatch runs, for a set, a question or a round.
        </Empty>
      ) : (
        <table className="w-full text-[0.93rem]">
          <thead>
            <tr className="t-note text-left">
              <th className="pb-2 font-normal">Lap</th>
              <th className="pb-2 text-right font-normal">Time</th>
              <th className="pb-2 text-right font-normal">Total</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            <tr className="text-ink-2">
              <td className="py-2 font-mono">{laps.length + 1}</td>
              <td className="py-2 text-right font-mono">{stopwatchParts(total - laps.at(-1)!)[0]}</td>
              <td className="py-2 text-right text-[0.84rem]">under way</td>
            </tr>
            {each
              .map((ms, i) => (
                <tr key={i}>
                  <td className="py-2">
                    <span className="font-mono">{i + 1}</span>
                    {i === fast && <span className="ml-3 text-[0.82rem] text-ink-2">fastest</span>}
                    {i === slow && <span className="ml-3 text-[0.82rem] text-ink-2">slowest</span>}
                  </td>
                  <td className="py-2 text-right font-mono">{written(ms)}</td>
                  <td className="py-2 text-right font-mono text-ink-2">{written(laps[i]!)}</td>
                </tr>
              ))
              .reverse()}
          </tbody>
        </table>
      )}
    </Panel>
  );
}

function History() {
  const all = useRows('stopwatch_sessions');
  const list = useMemo(() => all.slice().sort((a, b) => (a.startedAt < b.startedAt ? 1 : -1)), [all]);
  const [shown, setShown] = useState(10);
  return (
    <Panel i={3} title="History">
      {!list.length ? (
        <Empty small icon={TimerIcon} title="Nothing kept yet">
          Pause the stopwatch to keep its time here.
        </Empty>
      ) : (
        <ul className="divide-y">
          {list.slice(0, shown).map((w) => (
            <Kept key={w.id} w={w} />
          ))}
        </ul>
      )}
      {list.length > shown && (
        <Button size="sm" className="mt-4 w-full" onClick={() => setShown((n) => n + 20)}>
          Show earlier
        </Button>
      )}
    </Panel>
  );
}
function Kept({ w }: { w: StopwatchSession }) {
  const { timeFormat } = useSettings();
  const [open, setOpen] = useState(false);
  const laps = w.laps.map((t, i) => t - (w.laps[i - 1] ?? 0));
  return (
    <li className="group py-2.5">
      <div className="flex items-center gap-3">
        <span className="min-w-0 flex-1">
          <span className="block truncate">{w.label || 'Stopwatch'}</span>
          <span className="t-note">
            {mediumDate(w.date)}, {clockTime(w.startedAt.slice(11), timeFormat)}
            {w.countsAsFocus && ', counted as focus'}
          </span>
        </span>
        {laps.length > 0 && (
          <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="rounded-md text-[0.84rem] text-ink-2 underline decoration-line underline-offset-4 hover:text-ink">
            {laps.length} {laps.length === 1 ? 'lap' : 'laps'}
          </button>
        )}
        <span className="font-mono text-[0.92rem]">{written(w.ms)}</span>
        <span className="transition lg:opacity-0 lg:group-focus-within:opacity-100 lg:group-hover:opacity-100">
          <IconButton size="sm" icon={Trash2} label="Delete this time" onClick={() => toastUndo('Deleted', remove('stopwatch_sessions', w.id))} />
        </span>
      </div>
      {open && (
        <ol className="mt-2 grid grid-cols-2 gap-x-6 gap-y-1 rounded-well bg-well px-4 py-3 font-mono text-[0.84rem] sm:grid-cols-3">
          {laps.map((ms, i) => (
            <li key={i} className="flex justify-between gap-3">
              <span className="text-ink-3">{i + 1}</span> {written(ms)}
            </li>
          ))}
        </ol>
      )}
    </li>
  );
}
