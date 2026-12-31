import { CalendarDays, ChartNoAxesCombined, Grip, HeartPulse, Images, Leaf, NotebookPen, Repeat, ScrollText, SlidersHorizontal, Sun, Target, Timer, type LucideIcon } from 'lucide-react';

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  /** Pressed after G to go there. */
  key: string;
  /** Other addresses that belong to this module. */
  also?: string[];
  children?: { to: string; label: string }[];
}
export const NAV: NavItem[] = [
  { to: '/today', label: 'Today', icon: Sun, key: 't' },
  { to: '/calendar', label: 'Calendar', icon: CalendarDays, key: 'c' },
  { to: '/health', label: 'Health', icon: HeartPulse, key: 'h' },
  { to: '/goals', label: 'Goals', icon: Target, key: 'g', also: ['/placement'], children: [{ to: '/goals', label: 'All goals' }, { to: '/placement', label: 'Placement prep' }] },
  { to: '/journal', label: 'Journal', icon: NotebookPen, key: 'j' },
  { to: '/vision', label: 'Vision Board', icon: Images, key: 'v' },
  { to: '/habits', label: 'Habits', icon: Repeat, key: 'b' },
  { to: '/focus', label: 'Focus', icon: Timer, key: 'f', children: [{ to: '/focus/timer', label: 'Focus Timer' }, { to: '/focus/stopwatch', label: 'Stopwatch' }] },
  { to: '/review', label: 'Review', icon: ScrollText, key: 'r' },
  { to: '/year', label: 'Year in Color', icon: Grip, key: 'y' },
  {
    to: '/tracking', label: 'Tracking', icon: ChartNoAxesCombined, key: 'k',
    children: [{ to: '/tracking/daily', label: 'Daily' }, { to: '/tracking/weekly', label: 'Weekly' }, { to: '/tracking/monthly', label: 'Monthly' }, { to: '/tracking/yearly', label: 'Yearly' }],
  },
  { to: '/reset', label: 'Monthly Reset', icon: Leaf, key: 'm' },
  { to: '/settings', label: 'Settings', icon: SlidersHorizontal, key: 's' },
];
const under = (path: string, base: string) => path === base || path.startsWith(`${base}/`);
export const isActive = (item: NavItem, path: string) => [item.to, ...(item.also ?? [])].some((b) => under(path, b));
export const childActive = (to: string, path: string, siblings: { to: string }[]) => under(path, to) && !siblings.some((s) => s.to !== to && s.to.length > to.length && under(path, s.to));
