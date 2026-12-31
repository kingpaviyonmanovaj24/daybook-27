import { Pencil } from 'lucide-react';
import { useState } from 'react';
import { ml } from './forms';
import { setWaterTarget } from '../../logic/actions';
import { useSettings } from '../../data/store';
import { Button } from '../../ui/button';
import { cn } from '../../ui/cn';
import { Chip, NumberInput } from '../../ui/forms';
import { Popover } from '../../ui/overlay';
import { toast } from '../../ui/toast';

const SIZES = [1500, 2000, 2500, 3000];
const LEAST = 250;
const MOST = 10_000;

/** Where the one water target is changed, from any page. Every page reads the same setting, and nothing already logged is touched. */
export function WaterTargetForm({ onSaved, className }: { onSaved?: () => void; className?: string }) {
  const { waterTarget: saved } = useSettings();
  const [draft, setDraft] = useState<number | null>(saved);
  const wrong = draft !== null && (draft < LEAST || draft > MOST);
  const keep = (target: number | null) => {
    setWaterTarget(target);
    setDraft(target);
    toast(target ? `Your daily target is now ${ml(target)}` : 'No daily target', { kind: 'done', slot: 'water-target', detail: 'What you have logged stays as it is.' });
    onSaved?.();
  };
  return (
    <form
      className={className}
      onSubmit={(e) => {
        e.preventDefault();
        if (draft && !wrong) keep(Math.round(draft));
      }}
    >
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Common targets">
        {SIZES.map((n) => (
          <Chip key={n} on={draft === n} onClick={() => setDraft(n)}>
            <span className="font-mono text-[0.8rem]">{(n / 1000).toFixed(1)} L</span>
          </Chip>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <NumberInput value={draft} onChange={(n) => setDraft(n || null)} min={0} max={MOST} step={100} suffix="ml" label="Daily water target in millilitres" className="!w-36" />
        <Button type="submit" variant="primary" disabled={!draft || wrong || draft === saved}>
          Save
        </Button>
        {saved !== null && (
          <Button variant="ghost" onClick={() => keep(null)}>
            No target
          </Button>
        )}
      </div>
      <p className={cn('t-note mt-2.5 leading-relaxed', wrong && 'text-danger')} role={wrong ? 'alert' : undefined}>
        {wrong ? `Choose between ${ml(LEAST)} and ${ml(MOST)}.` : 'Needs differ from person to person. If you have a medical condition, ask a doctor what suits you.'}
      </p>
    </form>
  );
}

export function EditWaterTarget({ label = 'Edit target', className }: { label?: string; className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <Popover
      open={open}
      onOpenChange={setOpen}
      className="w-[min(20rem,calc(100vw-2rem))] p-5"
      trigger={
        <button type="button" className={cn('inline-flex items-center gap-1.5 rounded-md px-1.5 py-0.5 text-[0.82rem] text-ink-2 underline decoration-line underline-offset-4 transition hover:text-ink hover:decoration-accent', className)}>
          <Pencil size={13} strokeWidth={1.8} aria-hidden /> {label}
        </button>
      }
    >
      <p className="mb-3 font-serif text-[1.08rem]">Daily water target</p>
      <WaterTargetForm onSaved={() => setOpen(false)} />
    </Popover>
  );
}
