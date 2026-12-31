import { Dialog as RDialog, DropdownMenu as RMenu, Popover as RPopover, Tooltip as RTooltip } from 'radix-ui';
import { Check, X, type LucideIcon } from 'lucide-react';
import { useRef, type ReactElement, type ReactNode } from 'react';
import { create } from 'zustand';
import { cn } from './cn';

export function Tip({ label, side = 'top', children, disabled }: { label: ReactNode; side?: 'top' | 'right' | 'bottom' | 'left'; children: ReactElement; disabled?: boolean }) {
  if (disabled) return children;
  return (
    <RTooltip.Root>
      <RTooltip.Trigger asChild>{children}</RTooltip.Trigger>
      <RTooltip.Portal>
        <RTooltip.Content side={side} sideOffset={7} collisionPadding={10} className="popover glass-solid pointer-events-none z-[90] max-w-64 rounded-lg px-2.5 py-1.5 text-[0.8rem] text-ink">
          {label}
        </RTooltip.Content>
      </RTooltip.Portal>
    </RTooltip.Root>
  );
}

interface DialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  footer?: ReactNode;
  children: ReactNode;
  /** Asked before closing by Escape or a click outside; return false to stay. */
  canClose?: () => boolean;
}
const WIDTH = { sm: 'sm:max-w-[26rem]', md: 'sm:max-w-[34rem]', lg: 'sm:max-w-[46rem]', xl: 'sm:max-w-[62rem]' };

/** What a panel held is often gone the moment it closes. It keeps the last of it until it has left the screen. */
function useHeld<T>(open: boolean, now: T): T {
  const held = useRef(now);
  if (open) held.current = now;
  return held.current;
}

export function Dialog({ open, onOpenChange, size = 'md', canClose, ...now }: DialogProps) {
  const { title, description, footer, children } = useHeld(open, now);
  const guard = (e: Event) => {
    if (canClose && !canClose()) e.preventDefault();
  };
  return (
    <RDialog.Root open={open} onOpenChange={onOpenChange}>
      <RDialog.Portal>
        <RDialog.Overlay className="overlay fixed inset-0 z-50 grid place-items-end overflow-y-auto bg-black/38 sm:place-items-center sm:p-6">
          <RDialog.Content
            onEscapeKeyDown={guard}
            onPointerDownOutside={guard}
            className={cn('dialog glass-solid relative flex max-h-[92dvh] w-full flex-col rounded-b-none focus:outline-none sm:max-h-[min(88dvh,54rem)] sm:rounded-[22px]', WIDTH[size])}
          >
            <div className="flex items-start gap-4 px-5 pt-5 pr-14 pb-3 sm:px-7 sm:pt-6 sm:pr-14">
              <div className="min-w-0 flex-1">
                <RDialog.Title className="t-section text-[1.35rem]">{title}</RDialog.Title>
                {description ? <RDialog.Description className="t-label mt-1">{description}</RDialog.Description> : <RDialog.Description className="sr-only">{title}</RDialog.Description>}
              </div>
            </div>
            <RDialog.Close aria-label="Close" className="absolute top-4 right-4 grid size-9 place-items-center rounded-control text-ink-3 transition hover:bg-well hover:text-ink">
              <X size={18} strokeWidth={1.75} />
            </RDialog.Close>
            <div className="thin-bar min-h-0 flex-1 overflow-y-auto px-5 pt-1 pb-5 sm:px-7 sm:pb-6">{children}</div>
            {footer && <div className="flex flex-wrap items-center justify-end gap-2 border-t px-5 py-4 sm:px-7">{footer}</div>}
          </RDialog.Content>
        </RDialog.Overlay>
      </RDialog.Portal>
    </RDialog.Root>
  );
}

/** A tall panel from the side; from below on a phone. */
export function Sheet({ open, onOpenChange, side = 'right', wide, ...now }: Omit<DialogProps, 'size' | 'footer'> & { side?: 'left' | 'right'; wide?: boolean; header?: ReactNode }) {
  const { title, description, header, children } = useHeld(open, now);
  return (
    <RDialog.Root open={open} onOpenChange={onOpenChange}>
      <RDialog.Portal>
        <RDialog.Overlay className={cn('overlay fixed inset-0 z-50', side === 'left' ? 'bg-black/15' : 'bg-black/32')} />
        <RDialog.Content
          className={cn(
            'glass-solid fixed z-50 flex flex-col focus:outline-none max-sm:inset-x-0 max-sm:bottom-0 max-sm:max-h-[82dvh] max-sm:rounded-b-none sm:inset-y-3 sm:w-[calc(100vw-1.5rem)]',
            wide ? 'sm:max-w-[36rem]' : 'sm:max-w-[27rem]',
            side === 'left' ? 'sheet-left sm:left-3' : 'sheet sm:right-3',
          )}
        >
          <div className="flex items-start gap-3 px-6 pt-6 pb-4">
            <div className="min-w-0 flex-1">
              <RDialog.Title className="t-section text-[1.35rem]">{title}</RDialog.Title>
              <RDialog.Description className={description ? 't-label mt-1' : 'sr-only'}>{description ?? title}</RDialog.Description>
              {header}
            </div>
            <RDialog.Close aria-label="Close" className="-mt-1 -mr-2 grid size-9 shrink-0 place-items-center rounded-control text-ink-3 transition hover:bg-well hover:text-ink">
              <X size={18} strokeWidth={1.75} />
            </RDialog.Close>
          </div>
          <div className="thin-bar min-h-0 flex-1 overflow-y-auto px-6 pb-7">{children}</div>
        </RDialog.Content>
      </RDialog.Portal>
    </RDialog.Root>
  );
}

export function Popover({ trigger, children, align = 'start', side = 'bottom', className, open, onOpenChange }: { trigger: ReactElement; children: ReactNode; align?: 'start' | 'center' | 'end'; side?: 'top' | 'right' | 'bottom' | 'left'; className?: string; open?: boolean; onOpenChange?: (open: boolean) => void }) {
  return (
    <RPopover.Root open={open} onOpenChange={onOpenChange}>
      <RPopover.Trigger asChild>{trigger}</RPopover.Trigger>
      <RPopover.Portal>
        <RPopover.Content align={align} side={side} sideOffset={8} collisionPadding={12} className={cn('popover glass-solid z-[70] p-4 focus:outline-none', className)}>
          {children}
        </RPopover.Content>
      </RPopover.Portal>
    </RPopover.Root>
  );
}
export const PopoverClose = RPopover.Close;

export interface MenuItem {
  label: string;
  icon?: LucideIcon;
  onSelect: () => void;
  danger?: boolean;
  checked?: boolean;
  disabled?: boolean;
  /** Draw a line above this one. */
  divider?: boolean;
}
export function Menu({ trigger, items, align = 'end', label }: { trigger: ReactElement; items: (MenuItem | false | null | undefined)[]; align?: 'start' | 'end'; label?: string }) {
  return (
    <RMenu.Root>
      <RMenu.Trigger asChild>{trigger}</RMenu.Trigger>
      <RMenu.Portal>
        <RMenu.Content align={align} sideOffset={6} collisionPadding={12} className="popover glass-solid z-[70] min-w-48 rounded-[14px] p-1.5">
          {label && <RMenu.Label className="t-note px-3 pt-1.5 pb-1">{label}</RMenu.Label>}
          {items.filter((i): i is MenuItem => !!i).map((item) => (
            <div key={item.label}>
              {item.divider && <RMenu.Separator className="mx-2 my-1.5 h-px bg-line" />}
              <RMenu.Item
                disabled={item.disabled}
                onSelect={item.onSelect}
                className={cn('flex cursor-default items-center gap-2.5 rounded-lg px-3 py-2 text-[0.88rem] outline-none data-[disabled]:opacity-40 data-[highlighted]:bg-well-2', item.danger ? 'text-danger' : 'text-ink')}
              >
                {item.icon && <item.icon size={16} strokeWidth={1.75} aria-hidden />}
                <span className="flex-1">{item.label}</span>
                {item.checked && <Check size={15} strokeWidth={2} aria-label="selected" />}
              </RMenu.Item>
            </div>
          ))}
        </RMenu.Content>
      </RMenu.Portal>
    </RMenu.Root>
  );
}

/* ---- asking first ------------------------------------------------------- */

interface Ask {
  title: string;
  body?: string;
  confirm: string;
  cancel?: string;
  danger?: boolean;
  /** Extra choices, such as "only this day". */
  options?: { value: string; label: string }[];
}
const useAsk = create<{ ask: Ask | null; answer: ((value: string | null) => void) | null }>()(() => ({ ask: null, answer: null }));

/** Resolves to the chosen option (or 'yes'), or null when the person backs out. */
export const ask = (question: Ask): Promise<string | null> =>
  new Promise((resolve) => {
    useAsk.getState().answer?.(null);
    useAsk.setState({ ask: question, answer: resolve });
  });

export function AskHost() {
  const { ask: q, answer } = useAsk();
  const reply = (value: string | null) => {
    answer?.(value);
    useAsk.setState({ answer: null, ask: null });
  };
  const base = 'inline-flex min-h-10 items-center justify-center rounded-control px-4 py-2 text-[0.9rem] transition active:scale-[0.985]';
  const strong = q?.danger ? 'bg-danger text-solid font-medium hover:brightness-110' : 'bg-accent text-on-accent font-medium hover:brightness-110';
  return (
    <RDialog.Root open={!!q} onOpenChange={(o) => !o && reply(null)}>
      <RDialog.Portal>
        <RDialog.Overlay className="overlay fixed inset-0 z-[80] grid place-items-center bg-black/40 p-5">
          <RDialog.Content role="alertdialog" className="dialog glass-solid w-full max-w-[25rem] rounded-[20px] p-6 focus:outline-none">
            <RDialog.Title className="t-section">{q?.title}</RDialog.Title>
            <RDialog.Description className={q?.body ? 't-label mt-2 text-[0.9rem]' : 'sr-only'}>{q?.body ?? q?.title}</RDialog.Description>
            <div className={cn('mt-6 flex gap-2', q?.options ? 'flex-col' : 'justify-end')}>
              {q?.options?.map((o) => (
                <button key={o.value} type="button" onClick={() => reply(o.value)} className={cn(base, 'bg-well hover:bg-well-2')}>
                  {o.label}
                </button>
              ))}
              <button type="button" onClick={() => reply(null)} className={cn(base, 'text-ink-2 hover:bg-well')}>
                {q?.cancel ?? 'Cancel'}
              </button>
              {!q?.options && (
                <button type="button" autoFocus onClick={() => reply('yes')} className={cn(base, strong)}>
                  {q?.confirm}
                </button>
              )}
            </div>
          </RDialog.Content>
        </RDialog.Overlay>
      </RDialog.Portal>
    </RDialog.Root>
  );
}

export const TooltipProvider = RTooltip.Provider;
