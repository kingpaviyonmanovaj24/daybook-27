import { Check } from 'lucide-react';
import { useRef, type KeyboardEvent, type ReactNode } from 'react';
import { Row } from './parts';
import { PHASES } from '../../data/constants';
import { saveSettings, useSettings } from '../../data/store';
import type { Phase, Settings } from '../../data/types';
import { clockTime } from '../../lib/dates';
import { smallScene } from '../../scene/look';
import { cn, tintVar } from '../../ui/cn';
import { Panel } from '../../ui/display';
import { Switch } from '../../ui/forms';

const Land = ({ phase, clip }: { phase: Phase; clip?: string }) => (
  <span className="lit absolute inset-0 block" data-phase={phase} style={{ background: 'var(--sky)', clipPath: clip }}>
    <img src={smallScene(phase)} alt="" className="size-full" loading="lazy" decoding="async" draggable={false} />
  </span>
);

/** Choices shown as pictures. Arrow keys move between them, like any set of radio buttons. */
function Pick<T extends string>({ value, onChange, label, options, className }: { value: T; onChange: (v: T) => void; label: string; options: { id: T; label: string; body: ReactNode }[]; className: string }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const keys = (e: KeyboardEvent, i: number) => {
    const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const n = (i + d + options.length) % options.length;
    onChange(options[n]!.id);
    refs.current[n]?.focus();
  };
  return (
    <div role="radiogroup" aria-label={label} className={className}>
      {options.map((o, i) => (
        <button key={o.id} ref={(el) => void (refs.current[i] = el)} type="button" role="radio" aria-checked={o.id === value} aria-label={o.label} tabIndex={o.id === value ? 0 : -1} onClick={() => onChange(o.id)} onKeyDown={(e) => keys(e, i)} className="group rounded-[14px] text-left">
          {o.body}
        </button>
      ))}
    </div>
  );
}

const ACCENTS: { id: Settings['accent']; label: string }[] = [
  { id: 'auto', label: 'With the light' },
  { id: 'sage', label: 'Sage' },
  { id: 'blue', label: 'Blue' },
  { id: 'amber', label: 'Amber' },
  { id: 'clay', label: 'Clay' },
  { id: 'rose', label: 'Rose' },
];

export function Look({ i }: { i: number }) {
  const s = useSettings();
  const hours = (id: Phase) => {
    const at = PHASES.findIndex((p) => p.id === id);
    const time = (h: number) => clockTime(`${String(h).padStart(2, '0')}:00`, s.timeFormat);
    return `${time(PHASES[at]!.from)} to ${time(PHASES[(at + 1) % PHASES.length]!.from)}`;
  };
  const tile = (on: boolean, picture: ReactNode, title: string, note: string) => (
    <>
      <span className={cn('relative block aspect-video overflow-hidden rounded-[14px] ring-1 ring-line transition duration-300 ring-inset group-hover:brightness-[1.04]', on && 'outline-2 outline-offset-2 outline-accent')}>
        {picture}
        {on && (
          <span className="absolute top-2 right-2 grid size-6 place-items-center rounded-full bg-accent text-on-accent">
            <Check size={14} strokeWidth={2.4} aria-hidden />
          </span>
        )}
      </span>
      <span className="mt-2 block text-[0.9rem] leading-tight">{title}</span>
      <span className="t-note block">{note}</span>
    </>
  );
  return (
    <Panel id="look" i={i} title="Look" note="The landscape follows your day unless you ask it to stay.">
      <Pick
        value={s.theme}
        onChange={(theme) => saveSettings({ theme })}
        label="Landscape"
        className="grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-3 xl:grid-cols-4"
        options={[
          {
            id: 'auto',
            label: 'With the time of day',
            body: tile(
              s.theme === 'auto',
              <>
                <Land phase="morning" />
                <Land phase="evening" clip="polygon(38% 0, 100% 0, 100% 100%, 24% 100%)" />
                <Land phase="night" clip="polygon(74% 0, 100% 0, 100% 100%, 60% 100%)" />
              </>,
              'With the time of day',
              'Changes six times',
            ),
          },
          ...PHASES.map((p) => ({ id: p.id, label: p.label, body: tile(s.theme === p.id, <Land phase={p.id} />, p.label, hours(p.id)) })),
        ]}
      />
      <div className="mt-7 border-t pt-5">
        <p className="mb-3">Accent colour</p>
        <Pick
          value={s.accent}
          onChange={(accent) => saveSettings({ accent })}
          label="Accent colour"
          className="flex flex-wrap gap-x-5 gap-y-3"
          options={ACCENTS.map((a) => ({
            id: a.id,
            label: a.label,
            body: (
              <span className="flex flex-col items-center gap-1.5">
                <span className={cn('grid size-10 place-items-center rounded-full transition group-hover:scale-105', s.accent === a.id && 'outline-2 outline-offset-2 outline-accent')} style={{ background: a.id === 'auto' ? 'conic-gradient(from 210deg, var(--sage), var(--amber), var(--clay), var(--rose), var(--blue), var(--sage))' : tintVar(a.id) }}>
                  {s.accent === a.id && <Check size={17} strokeWidth={2.4} className="text-solid" aria-hidden />}
                </span>
                <span className={cn('text-[0.82rem]', s.accent === a.id ? 'text-ink' : 'text-ink-2')}>{a.label}</span>
              </span>
            ),
          }))}
        />
      </div>
      <div className="mt-6 border-t pt-5">
        <p className="mb-3">Typefaces</p>
        <Pick
          value={s.fonts}
          onChange={(fonts) => saveSettings({ fonts })}
          label="Typefaces"
          className="grid gap-3 sm:grid-cols-2"
          options={[
            { id: 'lora' as const, label: 'Lora with DM Sans', serif: "'Lora Variable'", sans: "'DM Sans Variable'" },
            { id: 'playfair' as const, label: 'Playfair Display with Inter', serif: "'Playfair Display Variable'", sans: "'Inter Variable'" },
          ].map((f) => ({
            id: f.id,
            label: f.label,
            body: (
              <span className={cn('block rounded-[14px] border p-4 transition', s.fonts === f.id ? 'border-accent bg-well' : 'border-line group-hover:bg-well')}>
                <span className="block text-[1.45rem] leading-tight font-medium" style={{ fontFamily: f.serif }}>
                  A year of becoming.
                </span>
                <span className="mt-1.5 block text-[0.88rem] text-ink-2" style={{ fontFamily: f.sans }}>
                  {f.label}
                </span>
              </span>
            ),
          }))}
        />
      </div>
      <div className="mt-6 border-t pt-3.5">
        <Row label="Show the climb" about="Whenever you finish a task or a habit, step over to the mountain for a moment and come straight back.">
          <Switch checked={s.showClimb} onChange={(showClimb) => saveSettings({ showClimb })} label="Show the climb" />
        </Row>
        <Row label="Less movement" about="Pages, cards and the climber change without gliding. If your device already asks for this, Daybook listens.">
          <Switch checked={s.calm} onChange={(calm) => saveSettings({ calm })} label="Less movement" />
        </Row>
      </div>
    </Panel>
  );
}
