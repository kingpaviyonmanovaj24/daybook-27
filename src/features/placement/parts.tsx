import { ExternalLink, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { siteName, webAddress } from '../../lib/web';
import { CONFIDENCE, TOPIC_STATUS } from '../../data/constants';
import type { Problem, Topic } from '../../data/types';
import { cn } from '../../ui/cn';
import { Tag } from '../../ui/display';
import { Tip } from '../../ui/overlay';

/** A link that leaves the diary. Text that is not a web address is shown as plain text. */
export function Out({ url, children, icon: Icon = ExternalLink, className }: { url: string; children?: ReactNode; icon?: LucideIcon; className?: string }) {
  const href = webAddress(url);
  if (!href) return url ? <span className={cn('break-all', className)}>{children ?? url}</span> : null;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={cn('inline-flex min-w-0 items-center gap-1.5 rounded-md underline decoration-line underline-offset-4 transition hover:decoration-accent', className)}>
      <Icon size={14} strokeWidth={1.7} className="shrink-0 text-ink-3" aria-hidden />
      <span className="truncate">{children ?? siteName(href)}</span>
      <span className="sr-only">(opens in a new tab)</span>
    </a>
  );
}

export const LEVELS: readonly { id: Problem['difficulty']; label: string; tint: string }[] = [
  { id: 'easy', label: 'Easy', tint: 'sage' },
  { id: 'medium', label: 'Medium', tint: 'blue' },
  { id: 'hard', label: 'Hard', tint: 'rose' },
];
export const Level = ({ of }: { of: Problem['difficulty'] }) => {
  const l = LEVELS.find((x) => x.id === of)!;
  return <Tag tint={l.tint}>{l.label}</Tag>;
};
export const STATUS_TINT: Record<Topic['status'], string> = { new: 'stone', learning: 'blue', practising: 'amber', revising: 'rose', solid: 'sage' };
export const statusOptions = TOPIC_STATUS.map((s) => ({ id: s.id, label: s.label, tint: STATUS_TINT[s.id] }));

/** Confidence as five small steps. */
export function Confidence({ value }: { value: number }) {
  return (
    <Tip label={`Confidence: ${CONFIDENCE[value]!.toLowerCase()}`}>
      <span tabIndex={0} role="img" aria-label={`Confidence: ${CONFIDENCE[value]}`} className="inline-flex items-end gap-[3px] rounded-sm">
        {[1, 2, 3, 4, 5].map((n) => (
          <span key={n} className="w-[5px] rounded-[1.5px]" style={{ height: 5 + n * 2.2, background: n <= value ? 'var(--accent)' : 'var(--well-2)' }} />
        ))}
      </span>
    </Tip>
  );
}

/** Days until the next look, from how sure the topic feels. */
export const REVISE_AFTER = [3, 1, 3, 7, 14, 30] as const;
export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
