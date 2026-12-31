import type { FormEvent, ReactNode } from 'react';
import { Trash2 } from 'lucide-react';
import { Button } from '../../ui/button';
import { cn } from '../../ui/cn';
import { closeCapture } from './capture';

/** The frame every form shares: fields above, decisions below, Ctrl+Enter to save. */
export function Form({ onSubmit, submit, onDelete, onCancel = closeCapture, children, disabled, extra }: { onSubmit: () => void; submit: string; onDelete?: () => void; onCancel?: () => void; children: ReactNode; disabled?: boolean; extra?: ReactNode }) {
  const go = (e?: FormEvent) => {
    e?.preventDefault();
    if (!disabled) onSubmit();
  };
  return (
    <form
      onSubmit={go}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
          e.preventDefault();
          go();
        }
      }}
      noValidate
    >
      <div className="space-y-5">{children}</div>
      <div className="mt-7 flex items-center gap-2">
        {onDelete && (
          <Button variant="danger" icon={Trash2} onClick={onDelete}>
            Delete
          </Button>
        )}
        {extra}
        <span className="flex-1" />
        <Button variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" disabled={disabled}>
          {submit}
        </Button>
      </div>
    </form>
  );
}

/** The first line of a form: large, unboxed, like the first line on a page. */
export function TitleInput({ value, onChange, placeholder, label, error }: { value: string; onChange: (v: string) => void; placeholder: string; label: string; error?: string | null }) {
  return (
    <div>
      <input
        autoFocus
        value={value}
        maxLength={300}
        aria-label={label}
        aria-invalid={!!error}
        placeholder={placeholder}
        autoComplete="off"
        onChange={(e) => onChange(e.target.value)}
        className={cn('w-full border-b bg-transparent pt-1 pb-2.5 font-serif text-[1.4rem] leading-snug transition-colors focus:border-accent focus:outline-none', error && 'border-danger')}
      />
      {error && <p className="mt-1.5 text-[0.8rem] text-danger">{error}</p>}
    </div>
  );
}

export const REMIND = [
  { id: '0', label: 'At the time' },
  { id: '5', label: '5 minutes before' },
  { id: '10', label: '10 minutes before' },
  { id: '15', label: '15 minutes before' },
  { id: '30', label: '30 minutes before' },
  { id: '60', label: '1 hour before' },
  { id: '120', label: '2 hours before' },
  { id: '1440', label: '1 day before' },
  { id: '2880', label: '2 days before' },
  { id: '10080', label: '1 week before' },
] as const;
export type RemindId = (typeof REMIND)[number]['id'];
