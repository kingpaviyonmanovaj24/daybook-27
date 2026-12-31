/** Notices when a newer Daybook is being served than the one this tab is running. */
const EVERY = 10 * 60_000;

export function watchForNewer(tell: () => void) {
  const mine = [...document.scripts].map((s) => /assets\/index-[\w-]+\.js/.exec(s.src)?.[0]).find(Boolean);
  if (!mine) return;
  let last = Date.now();
  let told = false;
  const look = async () => {
    if (told || document.visibilityState !== 'visible' || !navigator.onLine) return;
    last = Date.now();
    try {
      const page = await (await fetch(`./?fresh=${last}`, { cache: 'no-store' })).text();
      const now = /assets\/index-[\w-]+\.js/.exec(page)?.[0];
      if (!now || now === mine) return;
      told = true;
      tell();
    } catch {
      /* nothing is serving it just now */
    }
  };
  setInterval(() => void look(), EVERY);
  document.addEventListener('visibilitychange', () => Date.now() - last > 15_000 && void look());
}
