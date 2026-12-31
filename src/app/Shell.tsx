import { Component, Suspense, useEffect, useRef, type ReactNode } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router';
import { TriangleAlert } from 'lucide-react';
import { create } from 'zustand';
import { NAV } from './nav';
import { MobileBar } from './MobileBar';
import { Sidebar, toggleSidebar, useSidebar } from './Sidebar';
import { AddButton, TopBar } from './TopBar';
import { Welcome } from './Welcome';
import { CaptureDialog } from '../features/capture/CaptureDialog';
import { openCapture, useCapture } from '../features/capture/capture';
import { Cheers } from '../features/cheer/Cheers';
import { NotificationCenter } from '../features/reminders/Center';
import { NewPassword } from '../features/settings/Devices';
import { SearchDialog } from '../features/search/SearchDialog';
import { openSearch } from '../features/search/search';
import { JourneySheet } from '../features/journey/JourneySheet';
import { useMilestoneMoments } from '../features/journey/moments';
import { Reschedule } from '../features/today/Reschedule';
import { useRoom } from './room';
import { applyPreferences, showMode, showPhase, useLook } from '../scene/look';
import { Scene } from '../scene/Scene';
import { useStage } from '../scene/stage';
import { hasUnsaved, useSettings } from '../data/store';
import { setZone, useClock } from '../lib/clock';
import { cn, toTop } from '../ui/cn';
import { Button } from '../ui/button';
import { Empty, PageSkeleton } from '../ui/display';
import { AskHost, Dialog, TooltipProvider } from '../ui/overlay';
import { Toasts } from '../ui/toast';

export function Shell() {
  const narrow = useSidebar((s) => s.narrow);
  const { pathname, state } = useLocation();
  const { onboarded } = useSettings();
  const { alone, quiet } = useRoom();
  const away = useStage((s) => s.phase === 'lift' || s.phase === 'play');
  useLight();
  useShortcuts();
  useMilestoneMoments();

  const top = pathname.split('/')[1] ?? '';
  useEffect(() => {
    const elsewhere = onboarded && top !== 'today' && top !== '';
    useLook.setState({ quiet: elsewhere });
    if (elsewhere) void showMode('day');
  }, [top, onboarded]);
  // every page starts at its top, unless it only changed its own address
  const last = useRef(pathname);
  useEffect(() => {
    if (last.current !== pathname && !(state as { stay?: boolean } | null)?.stay) toTop();
    last.current = pathname;
  }, [pathname, state]);

  return (
    <TooltipProvider delayDuration={350} skipDelayDuration={200}>
      <a href="#main" onClick={(e) => { e.preventDefault(); document.getElementById('main')?.focus(); }} className="sr-only rounded-control bg-solid px-4 py-2 focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[95]">
        Skip to the page
      </a>
      <Scene />
      {onboarded ? (
        <>
          {!quiet && <Sidebar />}
          <div className={cn('transition-[padding] duration-300 ease-out-soft', quiet ? '' : narrow ? 'lg:pl-[88px]' : 'lg:pl-[246px]')}>
            <div data-away={away || undefined} inert={away} className="stage-page relative mx-auto max-w-[1360px] px-4 pb-32 sm:px-6 lg:px-8 lg:pb-16">
              {!quiet && <TopBar />}
              <main id="main" tabIndex={-1} className="focus:outline-none">
                <Fallback key={top} at={pathname}>
                  <Suspense fallback={<PageSkeleton />}>
                    <Outlet />
                  </Suspense>
                </Fallback>
              </main>
            </div>
          </div>
          {!alone && <MobileBar />}
          {!alone && !away && <AddButton />}
          <JourneySheet />
          <Reschedule />
          <Cheers />
          <CaptureDialog />
          <NotificationCenter />
          <SearchDialog />
          <ShortcutHelp />
        </>
      ) : (
        <Welcome />
      )}
      <NewPassword />
      <AskHost />
      <Toasts />
    </TooltipProvider>
  );
}

/** Keeps the environment in step with the clock and the settings. */
function useLight() {
  const s = useSettings();
  const now = useClock((c) => c.phase);
  const phase = s.theme === 'auto' ? now : s.theme;
  useEffect(() => applyPreferences(s), [s]);
  useEffect(() => setZone(s.timeZone), [s.timeZone]);
  useEffect(() => void showPhase(phase), [phase]);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (hasUnsaved()) e.preventDefault();
    };
    addEventListener('beforeunload', warn);
    return () => removeEventListener('beforeunload', warn);
  }, []);
}

/* ---- keyboard ------------------------------------------------------------ */

const useHelp = create<{ open: boolean }>()(() => ({ open: false }));
export const openShortcuts = () => useHelp.setState({ open: true });
const KEYS: [string, string][] = [
  ['Q', 'Add something'],
  ['Ctrl K or /', 'Search your diary'],
  ['[', 'Narrow or widen the sidebar'],
  ['Ctrl Enter', 'Save the open form'],
  ['Space', 'Start or pause, on the Focus page'],
  ['?', 'This list'],
];

function useShortcuts() {
  const go = useNavigate();
  const { onboarded } = useSettings();
  useEffect(() => {
    if (!onboarded) return;
    let waiting = 0;
    const press = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        openSearch();
        return;
      }
      const el = e.target instanceof HTMLElement ? e.target : document.body;
      if (e.ctrlKey || e.metaKey || e.altKey || el.closest('input, textarea, select, [contenteditable="true"], [role="dialog"], [role="menu"], [role="listbox"]') || useCapture.getState().open) return;
      if (waiting && Date.now() - waiting < 1400) {
        waiting = 0;
        const to = NAV.find((n) => n.key === e.key.toLowerCase());
        if (to) {
          e.preventDefault();
          go(to.children?.[0]?.to ?? to.to);
        }
        return;
      }
      if (e.key === 'g') waiting = Date.now();
      else if (e.key === 'q' || e.key === 'Q') {
        e.preventDefault();
        openCapture();
      } else if (e.key === '/') {
        e.preventDefault();
        openSearch();
      } else if (e.key === '[') toggleSidebar();
      else if (e.key === '?') openShortcuts();
    };
    addEventListener('keydown', press);
    return () => removeEventListener('keydown', press);
  }, [go, onboarded]);
}

function ShortcutHelp() {
  const open = useHelp((s) => s.open);
  const Key = ({ children }: { children: ReactNode }) => <kbd className="rounded-md bg-well-2 px-2 py-0.5 font-mono text-[0.8rem]">{children}</kbd>;
  return (
    <Dialog open={open} onOpenChange={(o) => useHelp.setState({ open: o })} title="Keyboard shortcuts" size="sm">
      <dl className="space-y-2.5">
        {KEYS.map(([k, what]) => (
          <div key={k} className="flex items-center justify-between gap-4">
            <dt>{what}</dt>
            <dd>
              <Key>{k}</Key>
            </dd>
          </div>
        ))}
      </dl>
      <p className="t-label mt-6 mb-2.5">Press G, then</p>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-2">
        {NAV.map((n) => (
          <div key={n.to} className="flex items-center justify-between">
            <dt className="text-[0.9rem]">{n.label}</dt>
            <dd>
              <Key>{n.key.toUpperCase()}</Key>
            </dd>
          </div>
        ))}
      </dl>
    </Dialog>
  );
}

/* ---- when a page breaks ----------------------------------------------------- */

class Fallback extends Component<{ children: ReactNode; at: string }, { error: Error | null }> {
  override state = { error: null as Error | null };
  override componentDidUpdate(before: { at: string }) {
    if (this.state.error && before.at !== this.props.at) this.setState({ error: null });
  }
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  override componentDidCatch(error: Error) {
    console.error('A page could not be shown', error);
  }
  override render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="glass mx-auto mt-24 max-w-lg p-6">
        <Empty
          icon={TriangleAlert}
          title="This page could not be opened"
          action={
            <>
              <Button variant="primary" onClick={() => location.reload()}>
                Reload
              </Button>
              <Button onClick={() => this.setState({ error: null })}>Try again</Button>
            </>
          }
        >
          Nothing in your diary was changed. ({this.state.error.message})
        </Empty>
      </div>
    );
  }
}
