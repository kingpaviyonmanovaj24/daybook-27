import type { LucideIcon } from 'lucide-react';
import type { ButtonHTMLAttributes, Ref } from 'react';
import { cn } from './cn';
import { Tip } from './overlay';

const VARIANT = {
  primary: 'bg-accent text-on-accent font-medium shadow-[0_8px_18px_-10px_var(--accent)] hover:brightness-110 active:brightness-95',
  soft: 'bg-well text-ink hover:bg-well-2',
  ghost: 'text-ink-2 hover:bg-well hover:text-ink',
  outline: 'border border-line text-ink hover:bg-well',
  danger: 'bg-danger/12 text-danger hover:bg-danger/20',
} as const;
const SIZE = { sm: 'h-8 px-3 text-[0.82rem] gap-1.5', md: 'h-10 px-4 text-[0.9rem] gap-2', lg: 'h-12 px-6 text-base gap-2.5' } as const;

type Props = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof VARIANT; size?: keyof typeof SIZE; icon?: LucideIcon; ref?: Ref<HTMLButtonElement> };

export function Button({ variant = 'soft', size = 'md', icon: Icon, className, children, type = 'button', ...rest }: Props) {
  return (
    <button
      type={type}
      className={cn('inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-control transition duration-200 active:scale-[0.985] disabled:pointer-events-none disabled:opacity-45', VARIANT[variant], SIZE[size], className)}
      {...rest}
    >
      {Icon && <Icon size={size === 'sm' ? 15 : 17} strokeWidth={1.75} aria-hidden />}
      {children}
    </button>
  );
}

type IconProps = Omit<Props, 'icon' | 'children' | 'size'> & { icon: LucideIcon; label: string; size?: 'sm' | 'md' | 'lg'; tip?: boolean };
const BOX = { sm: 'size-8', md: 'size-10', lg: 'size-12' } as const;

/** A button that is only an icon. The label is always there for screen readers and as a tooltip. */
export function IconButton({ icon: Icon, label, variant = 'ghost', size = 'sm', tip = true, className, type = 'button', ...rest }: IconProps) {
  const button = (
    <button
      type={type}
      aria-label={label}
      className={cn('relative inline-grid shrink-0 place-items-center rounded-control transition duration-200 active:scale-95 disabled:pointer-events-none disabled:opacity-40', VARIANT[variant], BOX[size], className)}
      {...rest}
    >
      <Icon size={size === 'lg' ? 21 : size === 'md' ? 18 : 16} strokeWidth={1.75} aria-hidden />
    </button>
  );
  return tip ? <Tip label={label}>{button}</Tip> : button;
}
