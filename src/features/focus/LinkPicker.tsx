import { ChevronDown, CircleCheck, Code2, GraduationCap, Search, Target, X, type LucideIcon } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { LinkTo } from './timer';
import { rows, useData } from '../../data/store';
import type { FocusSession } from '../../data/types';
import { readDiary } from '../../logic/diary';
import { studyName } from '../../logic/placement';
import { cn } from '../../ui/cn';
import { Popover } from '../../ui/overlay';

type Type = FocusSession['linkType'];
export const LINK_ICON: Record<Type, LucideIcon | null> = { none: null, task: CircleCheck, goal: Target, placement: GraduationCap, study: GraduationCap, project: Code2 };
const GROUPS: { type: Type; label: string }[] = [
  { type: 'task', label: 'Tasks' },
  { type: 'study', label: 'Study sessions' },
  { type: 'goal', label: 'Goals' },
  { type: 'project', label: 'Projects' },
  { type: 'placement', label: 'Topics' },
];

/** Everything a stretch of focus could belong to, most likely first. */
function useChoices(open: boolean): LinkTo[] {
  const t = useData();
  return useMemo(() => {
    if (!open) return [];
    const diary = readDiary();
    const list: LinkTo[] = [];
    const seen = new Set<string>();
    for (const x of [...diary.day(diary.today).tasks, ...diary.overdue()])
      if (!x.done && !seen.has(x.task.id)) {
        seen.add(x.task.id);
        list.push({ type: 'task', id: x.task.id, label: x.task.title });
      }
    for (const s of rows<'placement_study_sessions'>(t.placement_study_sessions)) if (!s.done && s.date === diary.today) list.push({ type: 'study', id: s.id, label: studyName(s) });
    for (const g of rows<'goals'>(t.goals)) if (g.status === 'active') list.push({ type: 'goal', id: g.id, label: g.title });
    for (const p of rows<'projects'>(t.projects)) list.push({ type: 'project', id: p.id, label: p.name });
    const topics = rows<'placement_topics'>(t.placement_topics).slice().sort((a, b) => +(a.status === 'new') - +(b.status === 'new') || a.order - b.order);
    for (const p of topics) list.push({ type: 'placement', id: p.id, label: p.name });
    return list;
  }, [t, open]);
}

export function LinkPicker({ value, onChange, className }: { value: LinkTo; onChange: (link: LinkTo) => void; className?: string }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const all = useChoices(open);
  const q = query.trim().toLowerCase();
  const found = all.filter((x) => !q || x.label.toLowerCase().includes(q));
  const Icon = LINK_ICON[value.type] ?? Target;
  const pick = (link: LinkTo) => {
    onChange(link);
    setOpen(false);
    setQuery('');
  };
  return (
    <span className={cn('inline-flex max-w-full items-center rounded-full bg-well', className)}>
      <Popover
        open={open}
        onOpenChange={setOpen}
        align="center"
        className="w-[min(24rem,calc(100vw-2rem))] p-2"
        trigger={
          <button type="button" className={cn('flex h-10 min-w-0 items-center gap-2.5 rounded-full px-4.5 text-[0.94rem] transition hover:bg-well-2 data-[state=open]:bg-well-2', value.type === 'none' && 'text-ink-2')}>
            <Icon size={16} strokeWidth={1.7} className="shrink-0 text-accent" aria-hidden />
            <span className="truncate">{value.type === 'none' ? value.label || 'What is this for?' : value.label}</span>
            {value.type === 'none' && !value.label && <ChevronDown size={14} className="shrink-0 text-ink-3" aria-hidden />}
          </button>
        }
      >
        <label className="flex h-10 items-center gap-2.5 px-2.5">
          <Search size={16} strokeWidth={1.7} className="shrink-0 text-ink-3" aria-hidden />
          <input
            autoFocus
            value={query}
            maxLength={120}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== 'Enter' || !q) return;
              e.preventDefault();
              pick(found[0] ?? { type: 'none', id: null, label: query.trim() });
            }}
            placeholder="Find something, or type a name"
            aria-label="Find what this focus is for"
            className="min-w-0 flex-1 bg-transparent focus:outline-none"
          />
        </label>
        <div className="thin-bar max-h-72 overflow-y-auto border-t pt-1.5">
          {q && !found.some((x) => x.label.toLowerCase() === q) && (
            <button type="button" onClick={() => pick({ type: 'none', id: null, label: query.trim() })} className="w-full rounded-lg px-3 py-2 text-left text-[0.92rem] transition hover:bg-well">
              Just call it <span className="font-medium">{query.trim()}</span>
            </button>
          )}
          {GROUPS.map((g) => {
            const items = found.filter((x) => x.type === g.type).slice(0, q ? 12 : g.type === 'placement' ? 4 : 6);
            if (!items.length) return null;
            return (
              <div key={g.type} role="group" aria-label={g.label} className="pb-1.5">
                <p className="t-note px-3 pt-2 pb-1">{g.label}</p>
                {items.map((x) => (
                  <button key={`${x.type}${x.id}`} type="button" onClick={() => pick(x)} className={cn('w-full truncate rounded-lg px-3 py-1.5 text-left text-[0.92rem] transition hover:bg-well', value.id === x.id && 'bg-accent/12')}>
                    {x.label}
                  </button>
                ))}
              </div>
            );
          })}
          {!found.length && !q && <p className="t-label px-3 py-4">Tasks, goals, projects and topics you add will be listed here.</p>}
        </div>
      </Popover>
      {(value.type !== 'none' || value.label) && (
        <button type="button" aria-label="Remove what this is for" onClick={() => onChange({ type: 'none', id: null, label: '' })} className="mr-1 grid size-8 shrink-0 place-items-center rounded-full text-ink-3 transition hover:bg-well-2 hover:text-ink">
          <X size={14} />
        </button>
      )}
    </span>
  );
}
