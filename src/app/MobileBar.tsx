import { CalendarDays, GraduationCap, Menu as MenuIcon, NotebookPen, Plus, Sun } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { isActive, NAV } from './nav';
import { openCapture } from '../features/capture/capture';
import { cn } from '../ui/cn';
import { Sheet } from '../ui/overlay';
import { useDaysBegun } from '../lib/clock';
import { DAYS_IN_YEAR } from '../lib/dates';
import { Bar } from '../ui/display';

/** The phone's navigation: four places and one way to add something, all within reach of a thumb. */
export function MobileBar() {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [pathname]);
  const begun = useDaysBegun();
  const item = (to: string, label: string, Icon: typeof Sun) => {
    const on = isActive({ to } as never, pathname);
    return (
      <Link to={to} aria-current={on ? 'page' : undefined} className={cn('flex flex-1 flex-col items-center gap-0.5 rounded-xl py-2 text-[0.7rem]', on ? 'text-accent' : 'text-ink-2')}>
        <Icon size={21} strokeWidth={on ? 2 : 1.6} aria-hidden />
        {label}
      </Link>
    );
  };
  return (
    <>
      <nav aria-label="Main" className="glass-solid fixed inset-x-2 z-40 flex items-center rounded-[20px] px-1.5 [bottom:max(0.5rem,env(safe-area-inset-bottom))] lg:hidden">
        {item('/today', 'Today', Sun)}
        {item('/calendar', 'Calendar', CalendarDays)}
        <button type="button" aria-label="Add something" onClick={() => openCapture()} className="mx-1 grid size-12 shrink-0 place-items-center rounded-2xl bg-accent text-on-accent shadow-[0_8px_18px_-8px_var(--accent)] transition active:scale-95">
          <Plus size={23} strokeWidth={1.8} />
        </button>
        {item('/journal', 'Journal', NotebookPen)}
        <button type="button" aria-expanded={open} onClick={() => setOpen(true)} className="flex flex-1 flex-col items-center gap-0.5 rounded-xl py-2 text-[0.7rem] text-ink-2">
          <MenuIcon size={21} strokeWidth={1.6} aria-hidden />
          More
        </button>
      </nav>
      <Sheet open={open} onOpenChange={setOpen} title="DAYBOOK 2027" description="A year of becoming." header={<Bar value={begun / DAYS_IN_YEAR} label="Year progress" className="mt-3" />}>
        <ul className="grid grid-cols-3 gap-2">
          {NAV.map((n) => (
            <li key={n.to}>
              <Link to={n.children?.[0]?.to ?? n.to} className={cn('flex h-[5.3rem] flex-col items-center justify-center gap-2 rounded-2xl text-center text-[0.8rem] transition', isActive(n, pathname) ? 'bg-accent/14 text-ink' : 'bg-well text-ink-2')}>
                <n.icon size={20} strokeWidth={1.6} className={isActive(n, pathname) ? 'text-accent' : ''} aria-hidden />
                {n.label}
              </Link>
            </li>
          ))}
          <li>
            <Link to="/placement" className={cn('flex h-[5.3rem] flex-col items-center justify-center gap-2 rounded-2xl text-center text-[0.8rem] transition', pathname.startsWith('/placement') ? 'bg-accent/14 text-ink' : 'bg-well text-ink-2')}>
              <GraduationCap size={20} strokeWidth={1.6} aria-hidden />
              Placement
            </Link>
          </li>
        </ul>
      </Sheet>
    </>
  );
}
