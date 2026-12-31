import type { LucideIcon } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router';
import { cn, step, tintVar } from './cn';

interface PanelProps {
  title?: ReactNode;
  note?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  /** Place in the entrance order. */
  i?: number;
  flush?: boolean;
  id?: string;
  as?: 'section' | 'div' | 'article';
}
export function Panel({ title, note, actions, children, className, i, flush, id, as: As = 'section' }: PanelProps) {
  // on a phone the note takes its own line under the title and the controls, instead of a narrow column beside them
  const apart = !!(note && actions);
  return (
    <As id={id} className={cn('glass rise', !flush && 'p-5 sm:p-6', className)} style={i === undefined ? undefined : step(i)}>
      {(title || actions) && (
        <header className={cn('mb-4 flex flex-wrap items-start justify-between gap-x-4 gap-y-2', flush && 'px-5 pt-5 sm:px-6 sm:pt-6')}>
          <div className={cn('min-w-0', apart && 'max-sm:contents')}>
            {title && <h2 className="t-section">{title}</h2>}
            {note && <p className={cn('t-note mt-0.5', apart && 'max-sm:order-3 max-sm:-mt-1 max-sm:w-full')}>{note}</p>}
          </div>
          {actions && <div className="flex max-w-full shrink-0 flex-wrap items-center gap-1.5">{actions}</div>}
        </header>
      )}
      {children}
    </As>
  );
}

/** The heading of every page except Today, set straight onto the sky. */
export function PageHeader({ title, lead, children, above }: { title: ReactNode; lead?: ReactNode; children?: ReactNode; above?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-5 pt-[4.3rem] pb-6 text-sky-ink lg:pt-6 lg:pb-7">
      <div className="max-w-2xl min-w-0">
        {above}
        <h1 className="t-page rise">{title}</h1>
        {lead && (
          <p className="rise mt-2 text-[1.02rem] leading-relaxed text-sky-ink-2" style={step(1)}>
            {lead}
          </p>
        )}
      </div>
      {children && (
        <div className="rise flex max-w-full min-w-0 flex-wrap items-center gap-2" style={step(2)}>
          {children}
        </div>
      )}
    </header>
  );
}

/** A small tray of glass for controls that would otherwise sit straight on the sky. */
export const Tray = ({ children, className, label }: { children: ReactNode; className?: string; label?: string }) => (
  <div role={label ? 'group' : undefined} aria-label={label} className={cn('glass flex max-w-full items-center gap-0.5 rounded-[14px] p-1 text-ink', className)}>
    {children}
  </div>
);

/** The parts of a page. Each has its own address, so the back button and bookmarks work. */
export function TabLinks({ items, label, className }: { items: readonly { to: string; label: string }[]; label: string; className?: string }) {
  const { pathname } = useLocation();
  const group = useId();
  const here = items.filter((i) => pathname === i.to || pathname.startsWith(`${i.to}/`)).sort((a, b) => b.to.length - a.to.length)[0];
  const box = useRef<HTMLElement>(null);
  useEffect(() => {
    // on a narrow screen the chosen part may be out of sight
    const el = box.current?.querySelector<HTMLElement>('[aria-current]');
    if (el && box.current) box.current.scrollTo({ left: el.offsetLeft - box.current.clientWidth / 2 + el.offsetWidth / 2, behavior: 'smooth' });
  }, [here?.to]);
  return (
    <nav ref={box} aria-label={label} className={cn('glass no-bar relative flex max-w-full overflow-x-auto rounded-[14px] p-1 text-ink', className)}>
      {items.map((i) => {
        const on = i.to === here?.to;
        return (
          <Link key={i.to} to={i.to} aria-current={on ? 'page' : undefined} className={cn('relative z-0 flex h-8 shrink-0 items-center rounded-[9px] px-3.5 text-[0.86rem] whitespace-nowrap transition-colors duration-200', on ? 'text-ink' : 'text-ink-2 hover:text-ink')}>
            {on && <motion.span layoutId={group} transition={{ type: 'spring', stiffness: 480, damping: 38 }} className="absolute inset-0 -z-10 rounded-[9px] bg-solid shadow-[0_1px_4px_var(--shade)]" />}
            {i.label}
          </Link>
        );
      })}
    </nav>
  );
}

export function Empty({ icon: Icon, title, children, action, small }: { icon?: LucideIcon; title: string; children?: ReactNode; action?: ReactNode; small?: boolean }) {
  return (
    <div className={cn('mx-auto flex max-w-sm flex-col items-center text-center', small ? 'py-5' : 'py-10')}>
      {Icon && <Icon size={small ? 20 : 26} strokeWidth={1.3} className="mb-3 text-accent" aria-hidden />}
      <p className={cn('font-serif', small ? 'text-[1.02rem]' : 'text-[1.2rem]')}>{title}</p>
      {children && <p className="t-label mt-1.5 leading-relaxed">{children}</p>}
      {action && <div className="mt-4 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  );
}

export function Bar({ value, tint, label, className, thick, track = true }: { value: number; tint?: string; label?: string; className?: string; thick?: boolean; track?: boolean }) {
  const color = tint ? (tint.startsWith('var') ? tint : tintVar(tint)) : 'var(--accent)';
  const pct = Math.max(0, Math.min(1, value)) * 100;
  return (
    <div role="progressbar" aria-label={label} aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} className={cn('overflow-hidden rounded-full', thick ? 'h-2' : 'h-1', className)} style={track ? { background: `color-mix(in oklab, ${color} 18%, transparent)` } : undefined}>
      <motion.div className="h-full rounded-full" style={{ background: color }} initial={false} animate={{ width: `${pct}%` }} transition={{ type: 'spring', stiffness: 90, damping: 20 }} />
    </div>
  );
}

export function Ring({ value, size = 64, width = 4, tint, children, label }: { value: number; size?: number; width?: number; tint?: string; children?: ReactNode; label: string }) {
  const r = (size - width) / 2;
  const color = tint ? tintVar(tint) : 'var(--accent)';
  const v = Math.max(0, Math.min(1, value));
  return (
    <span role="img" aria-label={`${label}: ${Math.round(v * 100)} percent`} className="relative inline-grid shrink-0 place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="absolute inset-0 -rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeOpacity={0.18} strokeWidth={width} />
        <motion.circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" pathLength={1} strokeDasharray="1 1" initial={false} animate={{ strokeDashoffset: 1 - v, opacity: v > 0 ? 1 : 0 }} transition={{ type: 'spring', stiffness: 70, damping: 18 }} />
      </svg>
      <span className="relative">{children}</span>
    </span>
  );
}

/** One fact: what it is, its value, and what it means. */
export function Fact({ label, value, unit, detail, className }: { label: string; value: ReactNode; unit?: string; detail?: ReactNode; className?: string }) {
  return (
    <div className={cn('min-w-0', className)}>
      <dt className="t-label">{label}</dt>
      <dd className="mt-1">
        <span className="t-figure text-[1.55rem] leading-none">{value}</span>
        {unit && <span className="t-label ml-1.5">{unit}</span>}
        {detail && <span className="t-note mt-1.5 block">{detail}</span>}
      </dd>
    </div>
  );
}
export const Facts = ({ children, cols = 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4', className }: { children: ReactNode; cols?: string; className?: string }) => <dl className={cn('grid gap-x-6 gap-y-6', cols, className)}>{children}</dl>;

export function Tag({ children, tint = 'stone', className }: { children: ReactNode; tint?: string; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[0.76rem] whitespace-nowrap text-ink', className)} style={{ background: `color-mix(in oklab, ${tintVar(tint)} 20%, transparent)` }}>
      {children}
    </span>
  );
}

export const Skeleton = ({ className, style }: { className?: string; style?: CSSProperties }) => <div aria-hidden className={cn('animate-[shimmer_1.6s_ease-in-out_infinite] rounded-well bg-well-2', className)} style={style} />;

/** What a page looks like for the instant before it arrives. */
export function PageSkeleton() {
  return (
    <div role="status" aria-label="Opening the page">
      <div className="pt-6 pb-8">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="mt-3 h-4 w-96 max-w-full" />
      </div>
      <div className="grid gap-5 lg:grid-cols-3">
        <div className="glass h-80 p-6 lg:col-span-2">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="mt-6 h-44 w-full" />
        </div>
        <div className="glass h-80 p-6">
          <Skeleton className="h-5 w-28" />
          <Skeleton className="mt-6 h-10 w-full" />
          <Skeleton className="mt-3 h-10 w-full" />
        </div>
      </div>
    </div>
  );
}

/** A number that counts to its new value instead of jumping. */
export function Count({ value, format = (n) => Math.round(n).toLocaleString('en-US') }: { value: number; format?: (n: number) => string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const from = useRef(value);
  const fmt = useRef(format);
  fmt.current = format;
  useEffect(() => {
    const a = from.current;
    from.current = value;
    const el = ref.current;
    if (!el) return;
    if (a === value || matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.calm !== undefined || document.hidden) {
      el.textContent = fmt.current(value);
      return;
    }
    let frame = 0;
    const start = performance.now();
    const run = (t: number) => {
      const p = Math.min(1, (t - start) / 650);
      el.textContent = fmt.current(a + (value - a) * (1 - (1 - p) ** 3));
      if (p < 1) frame = requestAnimationFrame(run);
    };
    frame = requestAnimationFrame(run);
    return () => {
      cancelAnimationFrame(frame);
      el.textContent = fmt.current(value);
    };
  }, [value]);
  return <span ref={ref}>{format(value)}</span>;
}

export function MoreLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} className="rounded-md px-2 py-1 text-[0.84rem] text-ink-2 underline decoration-line underline-offset-4 transition hover:text-ink hover:decoration-accent">
      {children}
    </Link>
  );
}

/** Folds long lists away until they are asked for. */
export function Fold({ summary, children, open: initial = false }: { summary: ReactNode; children: ReactNode; open?: boolean }) {
  const [open, setOpen] = useState(initial);
  return (
    <div>
      <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="flex w-full items-center gap-2 rounded-lg py-1.5 text-left text-[0.88rem] text-ink-2 transition hover:text-ink">
        <svg width="10" height="10" viewBox="0 0 10 10" className={cn('transition-transform duration-200', open && 'rotate-90')} aria-hidden>
          <path d="M3 1.5 7 5 3 8.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        {summary}
      </button>
      {open && <div className="pt-1">{children}</div>}
    </div>
  );
}
