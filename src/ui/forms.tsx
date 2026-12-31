import { Select as RSelect, Slider as RSlider, Switch as RSwitch } from 'radix-ui';
import { Check as CheckIcon, ChevronDown, Minus, Plus, Star } from 'lucide-react';
import { useEffect, useId, useLayoutEffect, useRef, useState, type InputHTMLAttributes, type KeyboardEvent, type ReactNode, type Ref, type TextareaHTMLAttributes } from 'react';
import { motion } from 'motion/react';
import { cn, tintVar } from './cn';

const box =
  'w-full rounded-control border border-transparent bg-well px-3.5 text-ink transition-colors duration-150 placeholder:text-ink-3 hover:bg-well-2 focus:border-accent focus:bg-well focus:outline-none aria-[invalid=true]:border-danger disabled:opacity-50';

export function Field({ label, hint, error, children, className, optional, group }: { label: ReactNode; hint?: ReactNode; error?: string | null; children: ReactNode; className?: string; optional?: boolean; group?: boolean }) {
  const inner = (
    <>
      <span className="t-label mb-1.5 flex items-baseline gap-1.5 font-medium">
        {label}
        {optional && <span className="font-normal text-ink-3">optional</span>}
      </span>
      {children}
      {error ? <span className="mt-1.5 block text-[0.8rem] text-danger">{error}</span> : hint ? <span className="t-note mt-1.5 block">{hint}</span> : null}
    </>
  );
  // a group of buttons must not be wrapped in a label, or clicking the caption presses the first one
  return group ? (
    <div role="group" className={cn('block', className)}>
      {inner}
    </div>
  ) : (
    <label className={cn('block', className)}>{inner}</label>
  );
}

export function Input({ className, ref, ...rest }: InputHTMLAttributes<HTMLInputElement> & { ref?: Ref<HTMLInputElement> }) {
  return <input ref={ref} autoComplete="off" className={cn(box, 'h-10', className)} {...rest} />;
}
export const TimeInput = ({ value, onChange, className, ...rest }: { value: string | null; onChange: (v: string | null) => void } & Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>) => (
  <Input type="time" value={value ?? ''} onChange={(e) => onChange(e.target.value || null)} {...rest} className={cn('font-mono text-[0.88rem]', className)} />
);

/** Grows with what is written in it. */
export function Textarea({ className, value, minRows = 2, bare, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement> & { minRows?: number; bare?: boolean }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);
  return <textarea ref={ref} rows={minRows} value={value} className={cn(bare ? 'block w-full resize-none bg-transparent focus:outline-none' : `${box} block resize-none py-2.5 leading-relaxed`, 'overflow-hidden', className)} {...rest} />;
}

/** Keeps whatever is being typed and reports a number only when there is one. */
export function NumberInput({ value, onChange, min = 0, max = 100000, step = 1, suffix, className, label }: { value: number | null; onChange: (n: number) => void; min?: number; max?: number; step?: number; suffix?: string; className?: string; label?: string }) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft !== null && draft.trim() !== '') {
      const n = Number(draft);
      if (Number.isFinite(n)) onChange(Math.min(max, Math.max(min, n)));
    }
    setDraft(null);
  };
  return (
    <span className={cn(box, 'flex h-10 items-center gap-1 pr-3 focus-within:border-accent', className)}>
      <input
        type="number"
        inputMode={step % 1 ? 'decimal' : 'numeric'}
        aria-label={label}
        min={min}
        max={max}
        step={step}
        value={draft ?? value ?? ''}
        onChange={(e) => {
          setDraft(e.target.value);
          const n = Number(e.target.value);
          if (e.target.value !== '' && Number.isFinite(n) && n >= min && n <= max) onChange(n);
        }}
        onBlur={commit}
        className="w-full min-w-0 [appearance:textfield] bg-transparent font-mono text-[0.92rem] focus:outline-none [&::-webkit-inner-spin-button]:appearance-none"
      />
      {suffix && <span className="t-note shrink-0">{suffix}</span>}
    </span>
  );
}

export function Stepper({ value, onChange, min, max, step = 1, label, format = String }: { value: number; onChange: (n: number) => void; min: number; max: number; step?: number; label: string; format?: (n: number) => string }) {
  const btn = 'grid size-9 place-items-center rounded-lg text-ink-2 transition hover:bg-well-2 hover:text-ink disabled:opacity-35';
  return (
    <span className="inline-flex h-10 items-center rounded-control bg-well px-0.5" role="group" aria-label={label}>
      <button type="button" className={btn} aria-label={`Less, ${label}`} disabled={value <= min} onClick={() => onChange(Math.max(min, value - step))}>
        <Minus size={15} />
      </button>
      <span className="min-w-16 px-1 text-center font-mono text-[0.9rem]" aria-live="polite">
        {format(value)}
      </span>
      <button type="button" className={btn} aria-label={`More, ${label}`} disabled={value >= max} onClick={() => onChange(Math.min(max, value + step))}>
        <Plus size={15} />
      </button>
    </span>
  );
}

export interface Option<T extends string> {
  id: T;
  label: string;
  tint?: string;
  hint?: string;
}

export function Select<T extends string>({ value, onChange, options, label, placeholder = 'Choose', className, size = 'md' }: { value: T | null; onChange: (v: T) => void; options: readonly Option<T>[]; label: string; placeholder?: string; className?: string; size?: 'sm' | 'md' }) {
  const current = options.find((o) => o.id === value);
  return (
    <RSelect.Root value={value ?? undefined} onValueChange={(v) => onChange(v as T)}>
      <RSelect.Trigger aria-label={label} className={cn(box, 'group flex items-center gap-2 text-left', size === 'sm' ? 'h-8 px-3 text-[0.84rem]' : 'h-10', className)}>
        {current?.tint && <Dot tint={current.tint} />}
        <span className={cn('min-w-0 flex-1 truncate', !current && 'text-ink-3')}>
          <RSelect.Value placeholder={placeholder}>{current?.label ?? placeholder}</RSelect.Value>
        </span>
        <ChevronDown size={15} className="shrink-0 text-ink-3 transition group-data-[state=open]:rotate-180" aria-hidden />
      </RSelect.Trigger>
      <RSelect.Portal>
        <RSelect.Content position="popper" sideOffset={6} collisionPadding={12} className="popover glass-solid z-[75] max-h-[min(22rem,var(--radix-select-content-available-height))] min-w-[var(--radix-select-trigger-width)] overflow-hidden rounded-[14px]">
          <RSelect.Viewport className="p-1.5">
            {options.map((o) => (
              <RSelect.Item key={o.id} value={o.id} className="flex cursor-default items-center gap-2.5 rounded-lg px-3 py-2 text-[0.88rem] text-ink outline-none data-[highlighted]:bg-well-2">
                {o.tint && <Dot tint={o.tint} />}
                <span className="min-w-0 flex-1">
                  <RSelect.ItemText>{o.label}</RSelect.ItemText>
                  {o.hint && <span className="t-note block">{o.hint}</span>}
                </span>
                <RSelect.ItemIndicator>
                  <CheckIcon size={15} strokeWidth={2} />
                </RSelect.ItemIndicator>
              </RSelect.Item>
            ))}
          </RSelect.Viewport>
        </RSelect.Content>
      </RSelect.Portal>
    </RSelect.Root>
  );
}
/** For pickers that may be left empty: Radix does not allow an empty value, so "none" travels as a dash. */
export function MaybeSelect<T extends string>({ value, onChange, options, none = 'None', ...rest }: { value: T | null; onChange: (v: T | null) => void; options: readonly Option<T>[]; none?: string; label: string; className?: string; size?: 'sm' | 'md' }) {
  return <Select<string> value={value ?? '-'} onChange={(v) => onChange(v === '-' ? null : (v as T))} options={[{ id: '-', label: none }, ...options]} {...rest} />;
}

export const Dot = ({ tint, className }: { tint: string; className?: string }) => <span aria-hidden className={cn('inline-block size-2 shrink-0 rounded-full', className)} style={{ background: tint.startsWith('var') ? tint : tintVar(tint) }} />;

/** A short row of choices where seeing all of them helps. */
export function Segmented<T extends string>({ value, onChange, options, label, size = 'md', className }: { value: T; onChange: (v: T) => void; options: readonly { id: T; label: ReactNode }[]; label: string; size?: 'sm' | 'md'; className?: string }) {
  const group = useId();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const move = (e: KeyboardEvent, i: number) => {
    const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const n = (i + d + options.length) % options.length;
    onChange(options[n]!.id);
    refs.current[n]?.focus();
  };
  return (
    <div role="radiogroup" aria-label={label} className={cn('no-bar inline-flex max-w-full overflow-x-auto rounded-control bg-well p-1', className)}>
      {options.map((o, i) => {
        const on = o.id === value;
        return (
          <button
            key={o.id}
            ref={(el) => void (refs.current[i] = el)}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={on ? 0 : -1}
            onClick={() => onChange(o.id)}
            onKeyDown={(e) => move(e, i)}
            className={cn('relative z-0 flex-1 rounded-[7px] whitespace-nowrap transition-colors duration-200', size === 'sm' ? 'h-7 px-3 text-[0.82rem]' : 'h-8 px-4 text-[0.88rem]', on ? 'text-ink' : 'text-ink-2 hover:text-ink')}
          >
            {on && <motion.span layoutId={group} transition={{ type: 'spring', stiffness: 480, damping: 38 }} className="absolute inset-0 -z-10 rounded-[7px] bg-solid shadow-[0_1px_4px_var(--shade)]" />}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** Several of these can be on at once. */
export function Chips<T extends string>({ value, onChange, options, label, className }: { value: readonly T[]; onChange: (v: T[]) => void; options: readonly Option<T>[]; label: string; className?: string }) {
  return (
    <div role="group" aria-label={label} className={cn('flex flex-wrap gap-1.5', className)}>
      {options.map((o) => (
        <Chip key={o.id} on={value.includes(o.id)} tint={o.tint} onClick={() => onChange(value.includes(o.id) ? value.filter((v) => v !== o.id) : [...value, o.id])}>
          {o.label}
        </Chip>
      ))}
    </div>
  );
}
export function Chip({ on, tint, onClick, children, className }: { on?: boolean; tint?: string; onClick: () => void; children: ReactNode; className?: string }) {
  return (
    <button
      type="button"
      aria-pressed={!!on}
      onClick={onClick}
      className={cn('inline-flex h-8 items-center gap-2 rounded-full border px-3.5 text-[0.84rem] whitespace-nowrap transition duration-150 active:scale-[0.98]', on ? 'border-transparent bg-accent text-on-accent' : 'border-line text-ink-2 hover:bg-well hover:text-ink', className)}
    >
      {tint && <Dot tint={tint} className={on ? 'ring-2 ring-on-accent/40' : ''} />}
      {children}
    </button>
  );
}

export function Switch({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <RSwitch.Root checked={checked} onCheckedChange={onChange} disabled={disabled} aria-label={label} className="relative h-6 w-11 shrink-0 rounded-full bg-well-2 ring-1 ring-line transition-colors duration-200 ring-inset disabled:opacity-40 data-[state=checked]:bg-accent">
      <RSwitch.Thumb className="block size-[18px] translate-x-[3px] rounded-full bg-ink-2 shadow transition duration-200 data-[state=checked]:translate-x-[23px] data-[state=checked]:bg-on-accent" />
    </RSwitch.Root>
  );
}

export function Slider({ value, onChange, min, max, step = 1, label, format = String }: { value: number; onChange: (n: number) => void; min: number; max: number; step?: number; label: string; format?: (n: number) => string }) {
  return (
    <RSlider.Root value={[value]} min={min} max={max} step={step} onValueChange={([v]) => onChange(v!)} className="relative flex h-8 w-full touch-none items-center select-none">
      <RSlider.Track className="relative h-1 grow rounded-full bg-well-2">
        <RSlider.Range className="absolute h-full rounded-full bg-accent" />
      </RSlider.Track>
      <RSlider.Thumb aria-label={label} aria-valuetext={format(value)} className="block size-[18px] rounded-full border-2 border-solid bg-accent shadow-[0_2px_6px_var(--shade)] transition hover:scale-110" />
    </RSlider.Root>
  );
}

/** The round tick used for tasks, habits and steps. It draws itself. */
export function Tick({ checked, onChange, label, size = 22, tint, square, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; size?: number; tint?: string; square?: boolean; disabled?: boolean }) {
  const touched = useRef(false);
  const color = tint ? tintVar(tint) : 'var(--accent)';
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={(e) => {
        e.stopPropagation();
        touched.current = true;
        onChange(!checked);
      }}
      className={cn('group/tick -m-2 grid shrink-0 place-items-center p-2 disabled:opacity-45', square ? 'rounded-[12px]' : 'rounded-full')}
    >
      <span
        data-fresh={(checked && touched.current) || undefined}
        className={cn('grid place-items-center border-[1.5px] transition-colors duration-200', square ? 'rounded-[6px]' : 'rounded-full', checked && touched.current && 'animate-[settle_0.34s_ease-out]')}
        style={{ width: size, height: size, borderColor: checked ? color : 'color-mix(in oklab, var(--ink) 42%, transparent)', background: checked ? color : 'transparent' }}
      >
        <svg viewBox="0 0 16 16" width={size * 0.68} height={size * 0.68} fill="none" strokeWidth={2.1} strokeLinecap="round" strokeLinejoin="round" aria-hidden className={cn(!checked && 'opacity-0 transition-opacity group-hover/tick:opacity-40')}>
          <path d="M3.4 8.6 6.6 11.7 12.7 4.9" pathLength={1} strokeDasharray={1} stroke={checked ? (tint ? 'var(--solid)' : 'var(--on-accent)') : 'var(--ink-2)'} className={cn(checked && touched.current && 'animate-[tick_0.28s_0.05s_ease-out_both]')} />
        </svg>
      </span>
    </button>
  );
}

/** Five points, for quality, confidence and ratings. */
export function Rating({ value, onChange, label, words, clearable }: { value: number; onChange: (n: number) => void; label: string; words?: readonly string[]; clearable?: boolean }) {
  const stars = useRef<(HTMLButtonElement | null)[]>([]);
  const move = (e: KeyboardEvent, n: number) => {
    const to = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? n + 1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? n - 1 : 0;
    if (!to || to > 5) return;
    e.preventDefault();
    onChange(to);
    stars.current[to]?.focus();
  };
  return (
    <span className="inline-flex items-center gap-2">
      <span role="radiogroup" aria-label={label} className="inline-flex">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            ref={(el) => void (stars.current[n] = el)}
            type="button"
            role="radio"
            aria-checked={value === n}
            tabIndex={n === (value || 1) ? 0 : -1}
            onKeyDown={(e) => move(e, n)}
            aria-label={`${n} of 5${words?.[n] ? `, ${words[n]}` : ''}`}
            onClick={() => onChange(clearable && value === n ? 0 : n)}
            className="grid size-8 place-items-center rounded-lg text-accent transition hover:bg-well active:scale-90"
          >
            <Star size={18} strokeWidth={1.6} fill={n <= value ? 'currentColor' : 'none'} className={n <= value ? '' : 'text-ink-3'} aria-hidden />
          </button>
        ))}
      </span>
      {words && <span className="t-label">{words[value]}</span>}
    </span>
  );
}

/** Comma or Enter turns text into a tag. */
export function TagInput({ value, onChange, placeholder = 'Add a tag', suggestions = [], label }: { value: string[]; onChange: (v: string[]) => void; placeholder?: string; suggestions?: string[]; label: string }) {
  const [text, setText] = useState('');
  const listId = useId();
  const add = (raw: string) => {
    const tags = raw.split(',').map((t) => t.trim().replace(/^#/, '')).filter(Boolean);
    const next = [...value];
    for (const t of tags) if (!next.some((v) => v.toLowerCase() === t.toLowerCase())) next.push(t.slice(0, 60));
    if (next.length !== value.length) onChange(next);
    setText('');
  };
  return (
    <div className={cn(box, 'flex min-h-10 flex-wrap items-center gap-1.5 px-2 py-1.5 focus-within:border-accent')}>
      {value.map((t) => (
        <button key={t} type="button" onClick={() => onChange(value.filter((v) => v !== t))} aria-label={`Remove ${t}`} className="group/tag rounded-md bg-well-2 px-2 py-0.5 text-[0.84rem] text-ink-2 transition hover:text-danger">
          {t} <span aria-hidden className="opacity-50">×</span>
        </button>
      ))}
      <input
        value={text}
        list={listId}
        aria-label={label}
        placeholder={value.length ? '' : placeholder}
        onChange={(e) => (e.target.value.includes(',') ? add(e.target.value) : setText(e.target.value))}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && text.trim()) {
            e.preventDefault();
            add(text);
          } else if (e.key === 'Backspace' && !text && value.length) onChange(value.slice(0, -1));
        }}
        onBlur={() => text.trim() && add(text)}
        className="min-w-24 flex-1 bg-transparent px-1.5 text-[0.9rem] focus:outline-none"
      />
      <datalist id={listId}>
        {suggestions.filter((s) => !value.includes(s)).map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>
    </div>
  );
}

/** Text that saves itself a moment after the typing stops, and at once when the field is left. */
export function useDraft(saved: string, save: (v: string) => void, wait = 500): [string, (v: string) => void, () => void] {
  const [draft, setDraft] = useState(saved);
  const latest = useRef({ draft, saved, save });
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  latest.current = { draft, saved, save };
  const editing = useRef(false);
  useEffect(() => {
    if (!editing.current) setDraft(saved);
  }, [saved]);
  const flush = () => {
    clearTimeout(timer.current);
    editing.current = false;
    const { draft: d, saved: s, save: fn } = latest.current;
    if (d !== s) fn(d);
  };
  const flushRef = useRef(flush);
  flushRef.current = flush;
  useEffect(() => () => flushRef.current(), []);
  const change = (v: string) => {
    editing.current = true;
    setDraft(v);
    latest.current.draft = v;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => flushRef.current(), wait);
  };
  return [draft, change, flush];
}
export function DraftText({ saved, onSave, className, ...rest }: { saved: string; onSave: (v: string) => void } & Omit<Parameters<typeof Textarea>[0], 'value' | 'onChange' | 'onBlur'>) {
  const [text, setText, flush] = useDraft(saved, onSave);
  return <Textarea value={text} onChange={(e) => setText(e.target.value)} onBlur={flush} className={className} {...rest} />;
}

/** A title that is edited where it stands. Emptying it changes nothing. */
export function InlineText({ saved, onSave, label, className, placeholder }: { saved: string; onSave: (v: string) => void; label: string; className?: string; placeholder?: string }) {
  const [text, setText] = useState(saved);
  useEffect(() => setText(saved), [saved]);
  return (
    <Textarea
      bare
      minRows={1}
      maxLength={390}
      value={text}
      aria-label={label}
      placeholder={placeholder}
      onChange={(e) => setText(e.target.value.replace(/\n/g, ' '))}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur();
        if (e.key === 'Escape') {
          setText(saved);
          e.currentTarget.blur();
        }
        if (e.key === 'Enter' || e.key === 'Escape') e.preventDefault();
      }}
      onBlur={() => {
        const next = text.trim();
        if (next && next !== saved) onSave(next);
        else setText(saved);
      }}
      className={cn('rounded-md transition-colors focus:bg-well', className)}
    />
  );
}

/** One line that adds to a list and stays ready for the next. */
export function AddLine({ onAdd, placeholder, label, className }: { onAdd: (text: string) => void; placeholder: string; label?: string; className?: string }) {
  const [text, setText] = useState('');
  return (
    <form
      className={cn('flex items-center gap-2.5', className)}
      onSubmit={(e) => {
        e.preventDefault();
        if (!text.trim()) return;
        onAdd(text.trim());
        setText('');
      }}
    >
      <Plus size={15} strokeWidth={1.8} className="shrink-0 text-ink-3" aria-hidden />
      <input value={text} maxLength={390} aria-label={label ?? placeholder} placeholder={placeholder} onChange={(e) => setText(e.target.value)} className="min-w-0 flex-1 bg-transparent py-1 focus:outline-none" />
      {text.trim() && (
        <button type="submit" className="rounded-lg bg-well px-2.5 py-1 text-[0.8rem] text-ink-2 transition hover:bg-well-2 hover:text-ink">
          Add
        </button>
      )}
    </form>
  );
}
