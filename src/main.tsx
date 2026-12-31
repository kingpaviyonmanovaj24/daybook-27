import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router/dom';
import './styles/index.css';
import { router } from './app/routes';
import { CannotOpen } from './app/CannotOpen';
import { ledger, openDiary, settings } from './data/store';
import { layOutDiary, startSync } from './sync/account';
import { comingBack, PROBLEM } from './sync/session';
import { currentDiary } from './sync/shelf';
import { indexedDbAdapter } from './data/indexeddb';
import { setZone, startClock } from './lib/clock';
import { watchForNewer } from './lib/fresh';
import { toast } from './ui/toast';
import { runForLeader } from './lib/leader';
import { openTimer } from './features/focus/timer';
import { startKeeper } from './features/review/keeper';
import { startMail } from './mail/mailer';
import { startReminders } from './features/reminders/engine';
import { sweepMedia } from './logic/actions';

const root = createRoot(document.getElementById('root')!);

async function open() {
  // on the way back from Google's sign-in page this page is only passed through
  if (await comingBack()) return;
  // development only: /?sandbox keeps experiments in a separate diary, and /?sandbox=blank in another one
  const sandbox = import.meta.env.DEV ? new URLSearchParams(location.search).get('sandbox') : null;
  const name = currentDiary(sandbox === null ? 'daybook-2027' : ['daybook-2027-sandbox', sandbox].filter(Boolean).join('-'));
  await openDiary(await indexedDbAdapter(name), name);
  await layOutDiary();
  setZone(settings().timeZone);
  startClock();
  runForLeader(name);
  void startSync(name);
  openTimer();
  startReminders();
  startKeeper();
  startMail();
  root.render(
    <StrictMode>
      <RouterProvider router={router} />
    </StrictMode>,
  );
  if (import.meta.env.DEV) {
    const [store, diary, actions] = await Promise.all([import('./data/store'), import('./logic/diary'), import('./logic/actions')]);
    Object.assign(window, { daybook: { ...store, ...diary, ...actions } });
  }
  const problem = sessionStorage.getItem(PROBLEM);
  sessionStorage.removeItem(PROBLEM);
  if (problem) toast('Not signed in', { kind: 'problem', detail: problem, life: 12_000 });
  void navigator.storage?.persist?.();
  // with an account, this waits until the other devices' pages are here too
  if (!ledger()?.account()) void sweepMedia();
}

open().catch((error: unknown) => {
  console.error(error);
  root.render(<CannotOpen error={error} />);
});

if ('serviceWorker' in navigator) {
  if (import.meta.env.PROD) {
    addEventListener('load', () => {
      watchForNewer(() => toast('A newer Daybook is ready', { kind: 'done', slot: 'newer', life: 60_000, action: { label: 'Reload', run: () => location.reload() } }));
      navigator.serviceWorker.register('./sw.js').catch(() => undefined);
      // the landscapes of the other hours can wait until this page has everything it needs
      void navigator.serviceWorker.ready.then((r) => setTimeout(() => r.active?.postMessage('keep the rest'), 6000));
    });
  } else {
    // the built app and the development server share an address; do not let one serve the other's files
    void navigator.serviceWorker.getRegistrations().then((all) => all.forEach((r) => void r.unregister()));
  }
}
