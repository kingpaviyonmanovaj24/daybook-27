/** Shown when the browser will not let the diary be opened at all. */
export function CannotOpen({ error }: { error: unknown }) {
  const detail = error instanceof Error ? error.message : String(error);
  return (
    <main className="grid min-h-dvh place-items-center p-6">
      <div className="glass max-w-lg p-8">
        <h1 className="t-page">Your diary could not be opened</h1>
        <p className="mt-3 text-ink-2">
          DAYBOOK keeps everything in this browser, and the browser refused access to its storage. This usually means a private window, blocked site data, or a full disk. Nothing has been deleted.
        </p>
        <p className="t-note mt-3 font-mono">{detail}</p>
        <button type="button" onClick={() => location.reload()} className="mt-6 h-10 rounded-control bg-accent px-5 font-medium text-on-accent">
          Try again
        </button>
      </div>
    </main>
  );
}
