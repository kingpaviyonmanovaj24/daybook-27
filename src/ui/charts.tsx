import { ChartColumn, Table2 } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Bar, BarChart, CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { IconButton } from './button';
import { cn, tintVar } from './cn';

export interface Series {
  key: string;
  label: string;
  tint: string;
}
type Value = number | null | [number, number];
export interface Point {
  /** Short label for the axis. */
  label: string;
  /** Full label for the hint and the table. */
  full?: string;
  values: Record<string, Value>;
}
interface FigureProps {
  title: string;
  /** What the figure measures, in a sentence. Every chart has one. */
  explains: ReactNode;
  data: Point[];
  series: Series[];
  format?: (n: number) => string;
  /** For the axis only, when it should be shorter than the hint. */
  axis?: (n: number) => string;
  /** For values that are ranges. */
  formatRange?: (from: number, to: number) => string;
  first?: string;
  actions?: ReactNode;
  empty?: string;
  className?: string;
  height?: number;
}

const still = () => document.documentElement.dataset.calm !== undefined || matchMedia('(prefers-reduced-motion: reduce)').matches;
const TICK = { fill: 'var(--ink-3)', fontSize: 11.5 } as const;
const has = (v: Value | undefined) => (Array.isArray(v) ? true : typeof v === 'number' && v !== 0);

function say(v: Value | undefined, p: Pick<FigureProps, 'format' | 'formatRange'>) {
  if (v === null || v === undefined) return '\u2013';
  if (Array.isArray(v)) return p.formatRange ? p.formatRange(v[0], v[1]) : `${v[0]} to ${v[1]}`;
  return (p.format ?? String)(v);
}

/** Heading, explanation, key, plot, and the same numbers as a table one click away. */
function Figure({ title, explains, series, data, first = 'Day', actions, empty = 'Nothing recorded for these days yet.', className, height = 190, format, formatRange, lines = [], named, children }: FigureProps & { lines?: Target[]; /** Every plot carries its own name, so no key is needed. */ named?: boolean; children: ReactNode }) {
  const [table, setTable] = useState(false);
  const any = data.some((p) => series.some((s) => has(p.values[s.key])));
  return (
    <figure className={cn('min-w-0', className)}>
      <figcaption className="mb-3 flex items-start justify-between gap-4 max-sm:flex-wrap max-sm:gap-y-1">
        <div className="min-w-0 max-sm:contents">
          <h3 className="font-serif text-[1.08rem] leading-snug font-medium">{title}</h3>
          <p className="t-note mt-0.5 max-w-prose max-sm:order-3 max-sm:mt-0 max-sm:w-full">{explains}</p>
        </div>
        <div className="-mt-1 flex shrink-0 items-center gap-1">
          {actions}
          {any && <IconButton icon={table ? ChartColumn : Table2} label={table ? 'Show the chart' : 'Show the numbers'} aria-pressed={table} onClick={() => setTable((t) => !t)} />}
        </div>
      </figcaption>
      {!named && (series.length > 1 || lines.length > 0) && any && !table && (
        <ul className="t-note mb-2 flex flex-wrap gap-x-4 gap-y-1" aria-label="Key">
          {series.length > 1 &&
            series.map((s) => (
              <li key={s.key} className="flex items-center gap-1.5">
                <span className="size-2.5 rounded-[3px]" style={{ background: tintVar(s.tint) }} aria-hidden /> {s.label}
              </li>
            ))}
          {lines.map((l) => (
            <li key={l.label} className="flex items-center gap-1.5">
              <svg width="18" height="4" aria-hidden>
                <path d="M0 2H18" stroke="var(--ink-2)" strokeWidth="1.500" strokeDasharray="5 4" />
              </svg>
              {l.label}
            </li>
          ))}
        </ul>
      )}
      {!any ? (
        <div className="grid place-items-center rounded-well border border-dashed px-6 text-center" style={{ height: Math.min(height, 150) }}>
          <p className="t-label max-w-xs">{empty}</p>
        </div>
      ) : table ? (
        <div className="thin-bar overflow-auto" style={{ maxHeight: Math.max(height, 220) }} tabIndex={0} role="region" aria-label={`${title}, as a table`}>
          <table className="w-full text-[0.86rem]">
            <thead>
              <tr>
                <th className="sticky top-0 border-b bg-solid py-1.5 pr-3 text-left font-medium">{first}</th>
                {series.map((s) => (
                  <th key={s.key} className="sticky top-0 border-b bg-solid py-1.5 pl-3 text-right font-medium">
                    {s.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.map((p, i) => (
                <tr key={i}>
                  <th scope="row" className="border-b py-1.5 pr-3 text-left font-normal text-ink-2">
                    {p.full ?? p.label}
                  </th>
                  {series.map((s) => (
                    <td key={s.key} className="t-figure border-b py-1.5 pl-3 text-right">
                      {say(p.values[s.key], { format, formatRange })}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div style={named ? undefined : { height }} className="text-ink [&_.recharts-surface]:overflow-visible [&_.recharts-surface:focus]:outline-none [&_.recharts-surface:focus-visible]:rounded-md [&_.recharts-surface:focus-visible]:outline-2 [&_.recharts-surface:focus-visible]:outline-accent">
          {children}
        </div>
      )}
    </figure>
  );
}

interface HintProps {
  active?: boolean;
  payload?: readonly { payload?: Point }[];
  series: Series[];
  format?: (n: number) => string;
  formatRange?: (from: number, to: number) => string;
  extra?: (p: Point) => ReactNode;
}
function Hint({ active, payload, series, format, formatRange, extra }: HintProps) {
  const point = payload?.[0]?.payload;
  if (!active || !point) return null;
  const rows = series.filter((s) => point.values[s.key] !== null && point.values[s.key] !== undefined);
  return (
    <div className="glass-solid !rounded-lg px-3 py-2 text-[0.82rem]">
      <p className="t-note">{point.full ?? point.label}</p>
      {rows.length ? (
        rows.map((s) => (
          <p key={s.key} className="mt-0.5 flex items-center gap-2 whitespace-nowrap">
            <span className="h-2.5 w-[3px] rounded-full" style={{ background: tintVar(s.tint) }} aria-hidden />
            {series.length > 1 && <span className="text-ink-2">{s.label}</span>}
            <span className="t-figure ml-auto pl-2">{say(point.values[s.key], { format, formatRange })}</span>
          </p>
        ))
      ) : (
        <p className="mt-0.5">Not recorded</p>
      )}
      {extra?.(point)}
    </div>
  );
}

/** Rounded where the value ends, square where it starts, with a sliver of space between stacked parts. */
interface MarkProps {
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  payload?: Point;
}
function mark(series: Series[], index: number, stacked: boolean, dim?: (p: Point) => boolean) {
  const s = series[index]!;
  return function Mark({ x = 0, y: top = 0, width = 0, height: tall = 0, payload }: MarkProps) {
    // an axis that runs downwards hands over heights below zero
    const height = Math.abs(tall);
    const y = tall < 0 ? top + tall : top;
    if (!payload || height < 0.5) return <g />;
    const range = Array.isArray(payload.values[s.key]);
    const last = !stacked || series.slice(index + 1).every((o) => !has(payload.values[o.key]));
    const base = !stacked || series.slice(0, index).every((o) => !has(payload.values[o.key]));
    const h = Math.max(1, height - (base ? 0 : 2));
    const r = last ? Math.min(4, h / 2, width / 2) : 0;
    const b = range ? r : 0;
    const d = `M${x} ${y + r}Q${x} ${y} ${x + r} ${y}H${x + width - r}Q${x + width} ${y} ${x + width} ${y + r}V${y + h - b}Q${x + width} ${y + h} ${x + width - b} ${y + h}H${x + b}Q${x} ${y + h} ${x} ${y + h - b}Z`;
    return <path d={d} fill={tintVar(s.tint)} opacity={dim?.(payload) ? 0.45 : 1} />;
  };
}

/** Round steps people can read: 1, 2, 2.5 or 5 of something, or whole parts of an hour. */
export function niceTicks(from: number, to: number, unit: 'number' | 'minutes' = 'number', most = 4): number[] {
  const span = Math.max(to - from, 1e-9);
  const steps = unit === 'minutes' ? [5, 10, 15, 30, 60, 120, 180, 240, 300, 600, 1200, 1800, 3000, 6000, 12000, 30000, 60000] : Array.from({ length: 8 }, (_, k) => [1, 2, ...(k ? [2.5] : []), 5].map((m) => m * 10 ** k)).flat();
  const step = steps.find((s) => span / s <= most) ?? span / most;
  const first = Math.floor(from / step + 1e-9) * step;
  const out = [first];
  while (out.at(-1)! < to - 1e-9) out.push(out.at(-1)! + step);
  return out;
}

interface Target {
  value: number;
  label: string;
}
const targetLine = (t: Target) => (
  <ReferenceLine key={t.label} y={t.value} stroke="var(--ink-2)" strokeOpacity={0.75} strokeWidth={1.5} strokeDasharray="5 4" ifOverflow="extendDomain" />
);

type PlotProps = FigureProps & {
  stacked?: boolean;
  target?: Target | null;
  targets?: Target[];
  domain?: [number | 'auto' | 'dataMin', number | 'auto' | 'dataMax'];
  ticks?: number[];
  /** What the axis counts, so its steps come out round. */
  unit?: 'number' | 'minutes';
  /** Lines may start near the values; bars always start at zero. */
  near?: boolean;
  reversed?: boolean;
  /** Points to draw more quietly, such as days still under way. */
  dim?: (p: Point) => boolean;
  extra?: (p: Point) => ReactNode;
};

function scale(p: PlotProps, stacked: boolean): number[] {
  if (p.ticks) return p.ticks;
  const lines = [...(p.targets ?? []), ...(p.target ? [p.target] : [])].map((t) => t.value);
  const each = p.data.map((d) => p.series.map((s) => d.values[s.key]).filter((v): v is number => typeof v === 'number'));
  const all = [...(stacked ? each.map((v) => v.reduce((a, b) => a + b, 0)) : each.flat()), ...lines];
  if (!all.length) return [0, 1];
  const high = Math.max(...all);
  return niceTicks(p.near ? Math.min(...all) : 0, high || 1, p.unit);
}
const frame = (p: PlotProps, ticks: number[], inset = 0) => [
  <CartesianGrid key="grid" vertical={false} stroke="var(--line)" />,
  <XAxis key="x" dataKey="label" tick={TICK} tickLine={false} axisLine={{ stroke: 'var(--line)' }} minTickGap={10} interval="equidistantPreserveStart" height={24} padding={{ left: inset, right: inset }} />,
  <YAxis key="y" tick={{ ...TICK, fontFamily: 'var(--ff-mono)', fontSize: 11 }} tickLine={false} axisLine={false} width="auto" ticks={ticks} interval={0} domain={p.domain ?? [ticks[0]!, ticks.at(-1)!]} reversed={p.reversed} allowDecimals={false} tickFormatter={(n: number) => (p.axis ?? p.format ?? String)(n)} />,
  <Tooltip key="tip" isAnimationActive={false} cursor={{ fill: 'var(--well-2)', stroke: 'var(--line)', opacity: 0.7 }} content={<Hint series={p.series} format={p.format} formatRange={p.formatRange} extra={p.extra} />} />,
];

/** Amounts per day, week or month. */
export function BarFigure(props: PlotProps) {
  const { data, series, stacked = false, target, targets, dim } = props;
  const ticks = scale(props, stacked);
  const lines = [...(targets ?? []), ...(target ? [target] : [])];
  return (
    <Figure {...props} lines={lines}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 14, right: 2, bottom: 0, left: 0 }} barCategoryGap="26%" barGap={2}>
          {frame(props, ticks)}
          {series.map((s, i) => (
            <Bar key={s.key} name={s.label} dataKey={(p: Point) => p.values[s.key]} stackId={stacked ? 'all' : undefined} maxBarSize={24} fill={tintVar(s.tint)} shape={mark(series, i, stacked, dim)} isAnimationActive={!still()} animationDuration={520} />
          ))}
          {lines.map(targetLine)}
        </BarChart>
      </ResponsiveContainer>
    </Figure>
  );
}

/** Change over time. A day without a record leaves a gap instead of a guess. */
export function LineFigure(props: PlotProps) {
  const { data, series, target, targets } = props;
  const few = data.length <= 32;
  const ticks = scale(props, false);
  const lines = [...(targets ?? []), ...(target ? [target] : [])];
  return (
    <Figure {...props} lines={lines}>
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 14, right: 8, bottom: 0, left: 0 }}>
          {frame(props, ticks, data.length <= 12 ? 20 : 6)}
          {lines.map(targetLine)}
          {series.map((s) => (
            <Line key={s.key} name={s.label} dataKey={(p: Point) => p.values[s.key] as number | null} type="monotone" stroke={tintVar(s.tint)} strokeWidth={2} dot={few ? { r: 2.6, fill: tintVar(s.tint), strokeWidth: 0 } : false} activeDot={{ r: 4.5, fill: tintVar(s.tint), stroke: 'var(--solid)', strokeWidth: 2 }} isAnimationActive={!still()} animationDuration={620} />
          ))}
        </ComposedChart>
      </ResponsiveContainer>
    </Figure>
  );
}

/** Several measures on one scale, each in a small plot of its own, so that equal values never hide each other. */
export function Multiples({ tint, ...props }: PlotProps & { tint: string }) {
  const { data, series, height = 78 } = props;
  const ticks = scale(props, false);
  return (
    <Figure {...props} named>
      <div className="grid grid-cols-2 gap-x-6 gap-y-5">
        {series.map((s) => (
          <div key={s.key} className="min-w-0">
            <p className="mb-1 flex items-baseline justify-between gap-2">
              <span className="t-label truncate">{s.label}</span>
              <span className="t-figure text-[1.05rem]">{say(data.findLast((p) => typeof p.values[s.key] === 'number')?.values[s.key], props)}</span>
            </p>
            <div style={{ height }}>
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={data} margin={{ top: 6, right: 6, bottom: 6, left: 6 }} accessibilityLayer title={`${s.label}: ${data.map((p) => say(p.values[s.key], props)).join(', ')}`}>
                  <CartesianGrid vertical={false} stroke="var(--line)" />
                  <XAxis dataKey="label" hide />
                  <YAxis hide ticks={ticks} domain={[ticks[0]!, ticks.at(-1)!]} interval={0} />
                  <Tooltip isAnimationActive={false} cursor={{ stroke: 'var(--line)' }} content={<Hint series={[{ ...s, tint }]} format={props.format} />} />
                  <Line dataKey={(p: Point) => p.values[s.key] as number | null} type="linear" stroke={tintVar(tint)} strokeWidth={2} dot={{ r: 3, fill: tintVar(tint), strokeWidth: 0 }} activeDot={{ r: 5, fill: tintVar(tint), stroke: 'var(--solid)', strokeWidth: 2 }} isAnimationActive={!still()} animationDuration={620} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>
        ))}
      </div>
    </Figure>
  );
}

export interface Share {
  id: string;
  label: ReactNode;
  value: number;
  text: string;
  tint?: string;
  detail?: ReactNode;
}
/** Parts of a whole, or things side by side, each named and counted where it stands. */
export function Shares({ items, max, label, tint = 'accent' }: { items: Share[]; max?: number; label: string; tint?: string }) {
  const top = max ?? Math.max(...items.map((i) => i.value), 0.0001);
  return (
    <ul aria-label={label} className="space-y-3">
      {items.map((s) => {
        const color = s.tint ? (s.tint.startsWith('var') ? s.tint : tintVar(s.tint)) : tintVar(tint);
        return (
          <li key={s.id}>
            <div className="flex items-center justify-between gap-4 text-[0.92rem]">
              <span className="min-w-0 truncate">{s.label}</span>
              <span className="t-figure shrink-0 text-[0.86rem] text-ink-2">{s.text}</span>
            </div>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full" style={{ background: `color-mix(in oklab, ${color} 16%, transparent)` }}>
              <div className="h-full rounded-full transition-[width] duration-700 ease-out-soft" style={{ width: `${Math.max(0, Math.min(1, s.value / top)) * 100}%`, background: color }} />
            </div>
            {s.detail && <p className="t-note mt-1">{s.detail}</p>}
          </li>
        );
      })}
    </ul>
  );
}
