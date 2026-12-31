import { AnimatePresence, motion } from 'motion/react';
import { CircleAlert, CircleCheck, Mountain, Undo2, X, type LucideIcon } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { create } from 'zustand';
import { cn } from './cn';

interface Act {
  label: string;
  run: () => void;
  icon?: LucideIcon;
  /** The one most people will want. */
  main?: boolean;
}
interface Toast {
  id: number;
  text: string;
  detail?: string;
  kind: 'plain' | 'done' | 'problem' | 'milestone' | 'cheer' | 'ask';
  action?: Act;
  /** A row of answers under the words, for a question. */
  answers?: Act[];
  /** A small picture instead of an icon. */
  art?: ReactNode;
  /** Colours the edge. */
  tint?: string;
  /** Only one message holds each slot; the next one takes its place. */
  slot?: string;
  life: number;
}
const useToasts = create<{ list: Toast[] }>()(() => ({ list: [] }));
let next = 1;

export function toast(text: string, options: Partial<Omit<Toast, 'id' | 'text'>> = {}) {
  const item: Toast = { id: next++, text, kind: 'plain', life: options.action ? 7000 : 3600, ...options };
  // good news replaces the problem it solved
  const over = (t: Toast) => t.text === text || (!!item.slot && t.slot === item.slot) || (item.kind === 'done' && t.kind === 'problem');
  useToasts.setState((s) => ({ list: [...s.list.filter((t) => !over(t)), item].slice(-3) }));
}
/** "Removed", with a way back. */
export const toastUndo = (text: string, undo: () => void) => toast(text, { action: { label: 'Undo', run: undo } });
const dismiss = (id: number) => useToasts.setState((s) => ({ list: s.list.filter((t) => t.id !== id) }));

/** Takes a question back when it has been answered somewhere else. */
export const dropToast = (slot: string) => useToasts.setState((s) => (s.list.some((t) => t.slot === slot) ? { list: s.list.filter((t) => t.slot !== slot) } : s));

const ICON: Record<Toast['kind'], LucideIcon | null> = { cheer: null, ask: null, plain: null, done: CircleCheck, problem: CircleAlert, milestone: Mountain };

export function Toasts() {
  const list = useToasts((s) => s.list);
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-24 z-[85] flex flex-col items-center gap-2 px-4 lg:bottom-7" role="status" aria-live="polite">
      <AnimatePresence initial={false}>
        {list.map((t) => (
          <Item key={t.id} toast={t} />
        ))}
      </AnimatePresence>
    </div>
  );
}

function Item({ toast: t }: { toast: Toast }) {
  const [held, setHeld] = useState(false);
  useEffect(() => {
    // a message waits while someone is reading or reaching for it
    if (held) return;
    const timer = setTimeout(() => dismiss(t.id), t.life);
    return () => clearTimeout(timer);
  }, [t, held]);
  const Icon = ICON[t.kind];
  return (
    <motion.div
      layout="position"
      initial={{ opacity: 0, y: 18, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 8, scale: 0.98, transition: { duration: 0.16 } }}
      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
      className={cn('glass-solid pointer-events-auto max-w-md rounded-[14px] py-2.5 pr-2.5 pl-4 text-[0.9rem]', t.answers && 'w-full sm:w-[27rem]')}
      style={t.tint ? { boxShadow: `inset 0 0 0 1px color-mix(in oklab, var(--${t.tint}) 45%, transparent), 0 18px 40px -22px var(--${t.tint})` } : undefined}
    >
      <div className="flex items-center gap-3">
      {t.art}
      {Icon && <Icon size={18} strokeWidth={1.75} className={t.kind === 'problem' ? 'shrink-0 text-danger' : 'shrink-0 text-accent'} aria-hidden />}
      <span className="min-w-0 flex-1">
        <span className={cn('block', (t.kind === 'cheer' || t.kind === 'ask') && 'font-serif text-[1.04rem] leading-snug', t.kind === 'cheer' && 'text-[1.16rem]')}>{t.text}</span>
        {t.detail && <span className="t-note block">{t.detail}</span>}
      </span>
      {t.action && (
        <button
          type="button"
          onClick={() => {
            t.action!.run();
            dismiss(t.id);
          }}
          className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-well px-3 text-[0.84rem] font-medium transition hover:bg-well-2"
        >
          {t.action.label === 'Undo' && <Undo2 size={14} aria-hidden />}
          {t.action.label}
        </button>
      )}
      <button type="button" aria-label="Dismiss" onClick={() => dismiss(t.id)} className="grid size-8 shrink-0 place-items-center rounded-lg text-ink-3 transition hover:bg-well hover:text-ink">
        <X size={15} />
      </button>
      </div>
      {t.answers && (
        <div className="mt-2.5 mb-1 grid grid-cols-2 gap-1.5 pr-1.5 sm:flex sm:flex-wrap">
          {t.answers.map((a) => (
            <button
              key={a.label}
              type="button"
              onClick={() => {
                dismiss(t.id);
                a.run();
              }}
              className={cn('inline-flex h-9 items-center justify-center gap-1.5 rounded-lg px-3 text-[0.84rem] font-medium transition', a.main ? 'bg-accent text-on-accent hover:brightness-110' : 'bg-well hover:bg-well-2')}
            >
              {a.icon && <a.icon size={15} strokeWidth={1.8} aria-hidden />}
              {a.label}
            </button>
          ))}
        </div>
      )}
    </motion.div>
  );
}
