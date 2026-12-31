import { AnimatePresence, motion } from 'motion/react';
import { CircleAlert, CircleCheck, Mountain, Undo2, X, type LucideIcon } from 'lucide-react';
import { useEffect } from 'react';
import { create } from 'zustand';

interface Toast {
  id: number;
  text: string;
  detail?: string;
  kind: 'plain' | 'done' | 'problem' | 'milestone';
  action?: { label: string; run: () => void };
  life: number;
}
const useToasts = create<{ list: Toast[] }>()(() => ({ list: [] }));
let next = 1;

export function toast(text: string, options: Partial<Omit<Toast, 'id' | 'text'>> = {}) {
  const item: Toast = { id: next++, text, kind: 'plain', life: options.action ? 7000 : 3600, ...options };
  // good news replaces the problem it solved
  const over = (t: Toast) => t.text === text || (item.kind === 'done' && t.kind === 'problem');
  useToasts.setState((s) => ({ list: [...s.list.filter((t) => !over(t)), item].slice(-3) }));
}
/** "Removed", with a way back. */
export const toastUndo = (text: string, undo: () => void) => toast(text, { action: { label: 'Undo', run: undo } });
const dismiss = (id: number) => useToasts.setState((s) => ({ list: s.list.filter((t) => t.id !== id) }));

const ICON: Record<Toast['kind'], LucideIcon | null> = { plain: null, done: CircleCheck, problem: CircleAlert, milestone: Mountain };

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
  useEffect(() => {
    const timer = setTimeout(() => dismiss(t.id), t.life);
    return () => clearTimeout(timer);
  }, [t]);
  const Icon = ICON[t.kind];
  return (
    <motion.div
      layout="position"
      initial={{ opacity: 0, y: 18, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 8, scale: 0.98, transition: { duration: 0.16 } }}
      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
      className="glass-solid pointer-events-auto flex max-w-md items-center gap-3 rounded-[14px] py-2.5 pr-2.5 pl-4 text-[0.9rem]"
    >
      {Icon && <Icon size={18} strokeWidth={1.75} className={t.kind === 'problem' ? 'shrink-0 text-danger' : 'shrink-0 text-accent'} aria-hidden />}
      <span className="min-w-0">
        <span className="block">{t.text}</span>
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
    </motion.div>
  );
}
