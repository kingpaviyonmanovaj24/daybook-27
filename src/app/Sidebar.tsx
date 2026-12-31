import { PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { Link, useLocation } from 'react-router';
import { create } from 'zustand';
import { childActive, isActive, NAV } from './nav';
import { useSettings } from '../data/store';
import { useClock, useDaysBegun } from '../lib/clock';
import { DAYS_IN_YEAR, plainDate, weekdayName, longDate } from '../lib/dates';
import { cn } from '../ui/cn';
import { Tip } from '../ui/overlay';
import { Bar } from '../ui/display';
import { Photo } from '../ui/photo';

const KEY = 'daybook:sidebar';
const wide = typeof matchMedia === 'undefined' ? null : matchMedia('(min-width: 1280px)');
/** The width someone chose, or else the one that suits the window. */
const fitting = () => {
  let chosen: string | null = null;
  try {
    chosen = localStorage.getItem(KEY);
  } catch {
    /* no memory, then the window decides */
  }
  return chosen ? chosen === 'narrow' : wide?.matches === false;
};
export const useSidebar = create<{ narrow: boolean }>()(() => ({ narrow: fitting() }));
wide?.addEventListener('change', () => useSidebar.setState({ narrow: fitting() }));
export const toggleSidebar = () => {
  const narrow = !useSidebar.getState().narrow;
  useSidebar.setState({ narrow });
  try {
    localStorage.setItem(KEY, narrow ? 'narrow' : 'wide');
  } catch {
    /* not remembered, still works */
  }
};

export function Mark({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden className="shrink-0 text-accent">
      <path d="M2.5 26 12.2 9.4l4.3 6.6 3-4.4L29.5 26Z" fill="currentColor" fillOpacity="0.16" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M9.4 14.2 12.2 9.4l2.7 4.2-1.6 1.7-1.5-1.3Z" fill="currentColor" />
      <circle cx="24" cy="7" r="2.6" fill="currentColor" />
    </svg>
  );
}

export function Sidebar() {
  const narrow = useSidebar((s) => s.narrow);
  const { pathname } = useLocation();
  return (
    <aside
      className={cn('glass fixed inset-y-3.5 left-3.5 z-30 hidden flex-col rounded-[24px] transition-[width] duration-300 ease-out-soft lg:flex', narrow ? 'w-[74px]' : 'w-[232px]')}
      aria-label="Main"
    >
      <div className={cn('flex items-center pt-5', narrow ? 'flex-col gap-3 px-2' : 'gap-3 pr-3 pl-5')}>
        <Link to="/today" className="flex min-w-0 flex-1 items-center gap-3 rounded-lg" aria-label="DAYBOOK 2027, open today">
          <Mark />
          {!narrow && (
            <span className="min-w-0 leading-tight">
              <span className="block font-serif text-[1.02rem] font-semibold tracking-[0.09em]">DAYBOOK</span>
              <span className="block font-serif text-[0.78rem] text-ink-3 italic">A year of becoming.</span>
            </span>
          )}
        </Link>
        <Tip label={narrow ? 'Widen the sidebar' : 'Narrow the sidebar'} side="right">
          <button type="button" onClick={toggleSidebar} aria-label={narrow ? 'Widen the sidebar' : 'Narrow the sidebar'} aria-expanded={!narrow} className="grid size-8 shrink-0 place-items-center rounded-lg text-ink-3 transition hover:bg-well hover:text-ink">
            {narrow ? <PanelLeftOpen size={17} strokeWidth={1.6} /> : <PanelLeftClose size={17} strokeWidth={1.6} />}
          </button>
        </Tip>
      </div>

      <nav className="no-bar mt-4 min-h-0 flex-1 overflow-y-auto px-2.5 pb-3">
        <ul className="relative">
          {NAV.map((item) => {
            const on = isActive(item, pathname);
            return (
              <li key={item.to}>
                <Tip label={item.label} side="right" disabled={!narrow}>
                  <Link
                    to={item.children?.[0]?.to ?? item.to}
                    aria-current={on ? 'page' : undefined}
                    aria-label={narrow ? item.label : undefined}
                    className={cn('relative flex h-[37px] items-center gap-3 rounded-[11px] transition-colors duration-150 [@media(max-height:760px)]:h-[33px]', narrow ? 'justify-center' : 'px-3', on ? 'text-ink' : 'text-ink-2 hover:bg-well hover:text-ink')}
                  >
                    {on && <motion.span layoutId="nav-here" className="absolute inset-0 rounded-[11px] bg-well-2" transition={{ type: 'spring', stiffness: 420, damping: 36 }} />}
                    {on && <motion.span layoutId="nav-mark" className="absolute top-1/2 left-0 h-4 w-[3px] -translate-y-1/2 rounded-full bg-accent" transition={{ type: 'spring', stiffness: 420, damping: 36 }} />}
                    <item.icon size={18} strokeWidth={on ? 1.9 : 1.6} className={cn('relative shrink-0', on && 'text-accent')} aria-hidden />
                    {!narrow && <span className={cn('relative truncate text-[0.91rem]', on && 'font-medium')}>{item.label}</span>}
                  </Link>
                </Tip>
                <AnimatePresence initial={false}>
                  {!narrow && on && item.children && (
                    <motion.ul initial={{ height: 0 }} animate={{ height: 'auto' }} exit={{ height: 0 }} transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }} className="ml-[21px] overflow-hidden border-l">
                      {item.children.map((c) => {
                        const here = childActive(c.to, pathname, item.children!);
                        return (
                          <li key={c.to} className="first:pt-1 last:pb-1">
                            <Link to={c.to} aria-current={here ? 'page' : undefined} className={cn('ml-2.5 block rounded-lg px-3 py-[5px] text-[0.85rem] transition', here ? 'font-medium text-ink' : 'text-ink-3 hover:bg-well hover:text-ink')}>
                              {c.label}
                            </Link>
                          </li>
                        );
                      })}
                    </motion.ul>
                  )}
                </AnimatePresence>
              </li>
            );
          })}
        </ul>
      </nav>
      <Foot narrow={narrow} />
    </aside>
  );
}

function Foot({ narrow }: { narrow: boolean }) {
  const real = useClock((c) => c.real);
  const n = useDaysBegun();
  const { name, about, avatarId } = useSettings();
  const who = name || 'Your profile';
  return (
    <div className={cn('border-t', narrow ? 'px-2 py-3' : 'px-4 py-3.5')}>
      {!narrow && (
        <div className="mb-3 px-1">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-[0.86rem]" title={longDate(real)}>
              {weekdayName(real, 'short')}, {plainDate(real)}
            </span>
            <span className="t-figure text-[0.76rem] text-ink-3">
              {n}/{DAYS_IN_YEAR}
            </span>
          </div>
          <Bar value={n / DAYS_IN_YEAR} label={`Day ${n} of ${DAYS_IN_YEAR}`} className="mt-2 !h-[3px]" />
        </div>
      )}
      <Tip label={narrow ? `${who}. Day ${n} of ${DAYS_IN_YEAR}` : ''} side="right" disabled={!narrow}>
        <Link to="/settings" aria-label={`${who}, personalise`} className={cn('flex items-center gap-3 rounded-[11px] transition hover:bg-well', narrow ? 'justify-center py-1' : 'px-1.5 py-1.5')}>
          <Avatar name={name} id={avatarId} />
          {!narrow && (
            <span className="min-w-0 leading-tight">
              <span className="block truncate text-[0.88rem] font-medium">{who}</span>
              <span className="t-note block truncate">{about || 'Personalise'}</span>
            </span>
          )}
        </Link>
      </Tip>
    </div>
  );
}

export function Avatar({ name, id, size = 34 }: { name: string; id: string | null; size?: number }) {
  return (
    <span className="grid shrink-0 place-items-center overflow-hidden rounded-full bg-accent/16 font-serif text-accent" style={{ width: size, height: size, fontSize: size * 0.42 }}>
      {id ? <Photo id={id} alt="" className="size-full object-cover" /> : name.trim() ? name.trim()[0]!.toUpperCase() : <Mark size={size * 0.56} />}
    </span>
  );
}
