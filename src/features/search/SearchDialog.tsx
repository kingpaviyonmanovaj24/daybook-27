import { BookOpen, CalendarDays, CornerDownLeft, FolderGit2, GraduationCap, ListChecks, Repeat, Search, Target, Vault, type LucideIcon } from 'lucide-react';
import { Dialog as RDialog } from 'radix-ui';
import { useMemo, useState, type KeyboardEvent } from 'react';
import { useNavigate } from 'react-router';
import { useSearch } from './search';
import { useLocked } from '../journal/lock';
import { NAV } from '../../app/nav';
import { rows, useData, type Tables } from '../../data/store';
import { mediumDate } from '../../lib/dates';
import { TRACK } from '../../data/constants';
import { cn } from '../../ui/cn';

interface Hit {
  id: string;
  title: string;
  detail: string;
  icon: LucideIcon;
  to: string;
  rank: number;
}

/** Looks through everything in the diary. Titles first, then what is written inside. */
function find(t: Tables, query: string, locked: boolean): Hit[] {
  const q = query.trim().toLowerCase();
  const pages: Hit[] = NAV.flatMap((n) => [{ to: n.to, label: n.label, icon: n.icon }, ...(n.children ?? []).filter((c) => c.to !== n.to).map((c) => ({ to: c.to, label: n.label === 'Tracking' ? `${c.label} tracking` : c.label, icon: n.icon }))]).map((p) => ({ id: p.to, title: p.label, detail: 'Page', icon: p.icon, to: p.to, rank: 0 }));
  if (!q) return pages.slice(0, 8);
  const hits: Hit[] = [];
  const add = (hit: Omit<Hit, 'rank'>, title: string, body = '') => {
    const at = title.toLowerCase().indexOf(q);
    if (at === 0) hits.push({ ...hit, rank: 1 });
    else if (at > 0) hits.push({ ...hit, rank: 2 });
    else if (body.toLowerCase().includes(q)) hits.push({ ...hit, rank: 3 });
  };
  for (const p of pages) add(p, p.title);
  for (const x of rows<'goals'>(t.goals)) add({ id: x.id, title: x.title, detail: 'Goal', icon: Target, to: `/goals/${x.id}` }, x.title, x.description);
  for (const x of rows<'tasks'>(t.tasks)) add({ id: x.id, title: x.title, detail: `Task, ${mediumDate(x.date)}`, icon: ListChecks, to: `/today/${x.date}` }, x.title, `${x.description} ${x.notes}`);
  for (const x of rows<'calendar_events'>(t.calendar_events)) add({ id: x.id, title: x.title, detail: `Event, ${mediumDate(x.date)}`, icon: CalendarDays, to: `/calendar?view=day&date=${x.date}` }, x.title, `${x.location} ${x.notes}`);
  for (const x of rows<'habits'>(t.habits)) add({ id: x.id, title: x.name, detail: 'Habit', icon: Repeat, to: '/habits' }, x.name, x.notes);
  // a closed journal is not searched, not even its titles
  if (!locked) for (const x of rows<'journal_entries'>(t.journal_entries)) add({ id: x.id, title: x.title || mediumDate(x.date), detail: `Journal, ${mediumDate(x.date)}`, icon: BookOpen, to: `/journal/${x.id}` }, x.title, `${x.text} ${x.tags.join(' ')}`);
  if (!locked) for (const x of rows<'memories'>(t.memories)) add({ id: x.id, title: x.title || x.text.slice(0, 60), detail: 'Memory vault', icon: Vault, to: '/journal/vault' }, x.title, x.text);
  for (const x of rows<'placement_topics'>(t.placement_topics)) add({ id: x.id, title: x.name, detail: TRACK[x.track].label, icon: GraduationCap, to: `/placement/${x.track}?topic=${x.id}` }, x.name, `${x.notes} ${x.checklist.map((c) => c.text).join(' ')}`);
  for (const x of rows<'placement_problems'>(t.placement_problems)) add({ id: x.id, title: x.title, detail: 'Coding problem', icon: GraduationCap, to: `/placement/dsa?topic=${x.topicId}` }, x.title, x.notes);
  for (const x of rows<'projects'>(t.projects)) add({ id: x.id, title: x.name, detail: 'Project', icon: FolderGit2, to: '/placement/projects' }, x.name, `${x.problem} ${x.tech.join(' ')}`);
  return hits.sort((a, b) => a.rank - b.rank).slice(0, 24);
}

export function SearchDialog() {
  const open = useSearch((s) => s.open);
  const [query, setQuery] = useState('');
  const [at, setAt] = useState(0);
  const go = useNavigate();
  const tables = useData();
  const locked = useLocked();
  const hits = useMemo(() => (open ? find(tables, query, locked) : []), [open, tables, query, locked]);
  const close = () => {
    useSearch.setState({ open: false });
    setQuery('');
    setAt(0);
  };
  const visit = (hit: Hit | undefined) => {
    if (!hit) return;
    close();
    go(hit.to);
  };
  const keys = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const n = hits.length ? (at + (e.key === 'ArrowDown' ? 1 : -1) + hits.length) % hits.length : 0;
      setAt(n);
      document.getElementById(`hit-${n}`)?.scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'Enter') {
      e.preventDefault();
      visit(hits[at]);
    }
  };
  return (
    <RDialog.Root open={open} onOpenChange={(o) => !o && close()}>
      <RDialog.Portal>
        <RDialog.Overlay className="overlay fixed inset-0 z-[60] bg-black/34" />
        <RDialog.Content className="popover glass-solid fixed top-[12vh] left-1/2 z-[60] flex max-h-[70vh] w-[min(38rem,calc(100vw-1.5rem))] -translate-x-1/2 flex-col rounded-[20px] focus:outline-none" onKeyDown={keys}>
          <RDialog.Title className="sr-only">Search your diary</RDialog.Title>
          <RDialog.Description className="sr-only">Type to find pages, tasks, goals, entries and topics.</RDialog.Description>
          <div className="flex items-center gap-3 border-b px-5">
            <Search size={18} strokeWidth={1.7} className="text-ink-3" aria-hidden />
            <input
              autoFocus
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setAt(0);
              }}
              placeholder="Find a page, a task, a goal, a line you wrote"
              role="combobox"
              aria-expanded
              aria-controls="hits"
              aria-activedescendant={hits.length ? `hit-${at}` : undefined}
              className="h-14 flex-1 bg-transparent text-[1.02rem] focus:outline-none"
            />
          </div>
          <ul id="hits" role="listbox" className="thin-bar overflow-y-auto p-2">
            {hits.map((h, i) => (
              <li key={`${h.icon.displayName}-${h.id}`} id={`hit-${i}`} role="option" aria-selected={i === at}>
                <button type="button" tabIndex={-1} onClick={() => visit(h)} onPointerMove={() => setAt(i)} className={cn('flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left', i === at && 'bg-well-2')}>
                  <h.icon size={17} strokeWidth={1.6} className="shrink-0 text-ink-3" aria-hidden />
                  <span className="min-w-0 flex-1 truncate">{h.title}</span>
                  <span className="t-note shrink-0">{h.detail}</span>
                  {i === at && <CornerDownLeft size={14} className="shrink-0 text-ink-3" aria-hidden />}
                </button>
              </li>
            ))}
            {!hits.length && <li className="t-label px-4 py-8 text-center">Nothing matches “{query}”.</li>}
          </ul>
        </RDialog.Content>
      </RDialog.Portal>
    </RDialog.Root>
  );
}
