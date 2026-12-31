import { RotateCcw } from 'lucide-react';
import { AREAS } from '../../logic/score';
import { defaultSettings } from '../../data/defaults';
import { saveSettings, useSettings } from '../../data/store';
import type { Settings } from '../../data/types';
import { Button } from '../../ui/button';
import { Panel } from '../../ui/display';
import { Slider, Stepper } from '../../ui/forms';

const BANDS = [
  { level: 1, label: 'Low' },
  { level: 2, label: 'Moderate' },
  { level: 3, label: 'Good' },
  { level: 4, label: 'Highly productive' },
] as const;

/** The whole formula, in the open. Every change recolours the year at once. */
export function ScoreEditor({ i }: { i?: number }) {
  const { score } = useSettings();
  const { weights, levels } = score;
  const total = Object.values(weights).reduce((a, b) => a + b, 0);
  const base = defaultSettings().score;
  const changed = JSON.stringify(base) !== JSON.stringify(score);
  const weigh = (id: keyof typeof weights, n: number) => {
    const next = { ...weights, [id]: n };
    if (Object.values(next).some((w) => w > 0)) saveSettings({ score: { ...score, weights: next } });
  };
  const level = (at: 0 | 1 | 2, n: number) => {
    const next = [...levels] as Settings['score']['levels'];
    next[at] = n;
    saveSettings({ score: { ...score, levels: next } });
  };
  const edges = [0, ...levels, 100];
  return (
    <Panel
      id="score"
      i={i}
      title="How the activity score works"
      note="A score from 0 to 100, made only of what you record. Yours to change."
      actions={
        changed && (
          <Button size="sm" variant="ghost" icon={RotateCcw} onClick={() => saveSettings({ score: base })}>
            Restore the original
          </Button>
        )
      }
    >
      <div className="grid gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <div>
          <p className="t-label mb-3 max-w-prose leading-relaxed">Each area can add up to its weight. Tasks and habits count only when some were planned, so an empty list never lowers a day, and writing something down can only raise it.</p>
          <dl>
            {AREAS.map((a) => (
              <div key={a.id} className="grid grid-cols-[1fr_3rem] items-center gap-x-4 border-b py-2 last:border-b-0 sm:grid-cols-[13rem_1fr_3rem]">
                <dt className="leading-tight">
                  {a.label}
                  <span className="t-note block">{a.how}</span>
                </dt>
                <dd className="order-3 col-span-2 sm:order-none sm:col-span-1">
                  <Slider value={weights[a.id]} onChange={(n) => weigh(a.id, n)} min={0} max={60} step={5} label={`Weight of ${a.label.toLowerCase()}`} format={(n) => `${n} points`} />
                </dd>
                <dd className="t-figure text-right text-[0.92rem]">{total ? Math.round((weights[a.id] / total) * 100) : 0}%</dd>
              </div>
            ))}
          </dl>
        </div>
        <div>
          <p className="t-label mb-4 leading-relaxed">What each colour means. Move the edges if your good days look different from the usual.</p>
          <div className="flex gap-0.5" aria-hidden>
            {BANDS.map((b) => (
              <span key={b.level} className="h-3 transition-[flex-grow] duration-300 first:rounded-l-full last:rounded-r-full" style={{ flexGrow: edges[b.level]! - edges[b.level - 1]!, flexBasis: 0, background: `var(--level-${b.level})` }} />
            ))}
          </div>
          <ul className="mt-5 space-y-3">
            {BANDS.map((b) => (
              <li key={b.level} className="flex min-h-10 items-center gap-3">
                <span className="size-3.5 shrink-0 rounded-full" style={{ background: `var(--level-${b.level})` }} aria-hidden />
                <span className="flex-1">{b.label}</span>
                {b.level === 1 ? (
                  <span className="t-note">
                    below <span className="font-mono">{levels[0]}</span>
                  </span>
                ) : (
                  <>
                    <span className="t-note">from</span>
                    <Stepper value={levels[b.level - 2]!} onChange={(n) => level((b.level - 2) as 0 | 1 | 2, n)} min={edges[b.level - 2]! + 5} max={edges[b.level]! - 5} step={5} label={`${b.label} starts at`} />
                  </>
                )}
              </li>
            ))}
          </ul>
          <p className="t-label mt-5 leading-relaxed">Grey only means there was nothing to score. It is never read as a bad day.</p>
        </div>
      </div>
    </Panel>
  );
}
