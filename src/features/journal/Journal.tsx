import { ArrowRight, Heart, Images, LockKeyhole, MapPin, PenLine, Plus, Search, X } from 'lucide-react';
import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { closeGate, useCovered } from './lock';
import { Gate } from './LockScreen';
import { ownWords } from './prompts';
import { MoodFace } from '../health/forms';
import { dailyEntry, excerpt } from '../../logic/entries';
import { rows, useData, useSettings } from '../../data/store';
import { ENTRY_TYPE, ENTRY_TYPES, MOOD } from '../../data/constants';
import type { JournalEntry } from '../../data/types';
import { useToday } from '../../lib/clock';
import { addMonths, dayNumber, daysInMonth, fullDate, monthName, monthOf, MONTHS, weekdayName, type DateKey } from '../../lib/dates';
import { Button } from '../../ui/button';
import { cn, step } from '../../ui/cn';
import { MonthPicker } from '../../ui/dates';
import { Empty, PageHeader, Panel } from '../../ui/display';
import { Chip } from '../../ui/forms';
import { Menu } from '../../ui/overlay';
import { Photo } from '../../ui/photo';

type Filter = JournalEntry['type'] | 'all' | 'kept' | 'draft';
const latest = (a: JournalEntry, b: JournalEntry) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.createdAt < b.createdAt ? 1 : -1);
const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;

export default function Journal() {
  useEffect(() => {
    document.title = 'Journal \u00b7 DAYBOOK 2027';
  }, []);
  return (
    <Gate>
      <Pages />
    </Gate>
  );
}

function Pages() {
  const go = useNavigate();
  const today = useToday();
  const { journalLock } = useSettings();
  const covered = useCovered();
  const table = useData((s) => s.journal_entries);
  const all = useMemo(() => rows<'journal_entries'>(table).slice().sort(latest), [table]);
  const [filter, setFilter] = useState<Filter>('all');
  const [tag, setTag] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const words = useDeferredValue(query.trim().toLowerCase());
  const narrowed = filter !== 'all' || !!tag || !!words;
  const list = useMemo(
    () =>
      all.filter(
        (e) =>
          (filter === 'all' || (filter === 'kept' ? e.favorite : filter === 'draft' ? e.draft : e.type === filter)) &&
          (!tag || e.tags.includes(tag)) &&
          (!words || words.split(/\s+/).every((w) => `${e.title} ${e.text} ${e.tags.join(' ')} ${e.location} ${fullDate(e.date)}`.toLowerCase().includes(w))),
      ),
    [all, filter, tag, words],
  );
  const [shown, setShown] = useState(40);
  const front = !narrowed ? all[0] : undefined;
  const rest = front ? list.slice(1) : list;
  const months = useMemo(() => {
    const map = new Map<string, JournalEntry[]>();
    for (const e of rest.slice(0, shown)) map.set(monthOf(e.date), [...(map.get(monthOf(e.date)) ?? []), e]);
    return [...map];
  }, [rest, shown]);
  const written = dailyEntry(today);
  const kinds = ENTRY_TYPES.filter((t) => all.some((e) => e.type === t.id));

  return (
    <>
      <PageHeader title="Journal" lead="Written for no one but you.">
        {journalLock && (
          <Button variant="outline" icon={LockKeyhole} onClick={closeGate} className="glass !text-ink">
            Close it
          </Button>
        )}
        <span className="inline-flex">
          <Button variant="primary" icon={PenLine} onClick={() => go(written ? `/journal/${written.id}` : '/journal/new')} className="rounded-r-none">
            {written ? 'Today\u2019s page' : 'Write today\u2019s page'}
          </Button>
          <Menu
            label="Another kind of page"
            trigger={
              <button type="button" aria-label="Another kind of page" className="grid w-10 place-items-center rounded-r-control border-l border-on-accent/25 bg-accent text-on-accent transition hover:brightness-110">
                <Plus size={16} />
              </button>
            }
            items={ENTRY_TYPES.filter((t) => t.id !== 'daily' || written).map((t) => ({ label: t.id === 'daily' ? 'A second page for today' : t.label, onSelect: () => void go(`/journal/new?type=${t.id}${t.id === 'daily' ? '&another=1' : ''}`) }))}
          />
        </span>
      </PageHeader>

      {!all.length ? (
        <div className="paper rise mx-auto max-w-2xl px-8 py-20 text-center">
          <p className="font-serif text-[1.7rem] leading-snug">The first page is the quietest one.</p>
          <p className="mx-auto mt-3 max-w-sm leading-relaxed opacity-75">Write a line, a list or a whole evening. It stays on this device, and only you can read it.</p>
          <Button variant="primary" size="lg" icon={PenLine} className="mt-8" onClick={() => go('/journal/new')}>
            Begin
          </Button>
        </div>
      ) : (
        <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_19rem] [&>*]:min-w-0">
          <div>
            {front && <Front e={front} covered={covered} />}
            <div className="glass rise my-5 flex flex-wrap items-center gap-2 rounded-[18px] p-2" style={step(2)}>
              <label className="flex h-9 min-w-44 flex-1 items-center gap-2 px-2.5">
                <Search size={16} strokeWidth={1.7} className="shrink-0 text-ink-3" aria-hidden />
                <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search every page" aria-label="Search the journal" className="min-w-0 flex-1 bg-transparent focus:outline-none" />
                {query && (
                  <button type="button" aria-label="Clear search" onClick={() => setQuery('')} className="grid size-7 place-items-center rounded-md text-ink-3 hover:text-ink">
                    <X size={14} />
                  </button>
                )}
              </label>
              <div role="group" aria-label="Kind of page" className="no-bar flex max-w-full gap-1 overflow-x-auto">
                <Chip on={filter === 'all'} onClick={() => setFilter('all')} className="!border-transparent">
                  All
                </Chip>
                {kinds.map((k) => (
                  <Chip key={k.id} on={filter === k.id} onClick={() => setFilter(filter === k.id ? 'all' : k.id)} className="!border-transparent">
                    {k.plural}
                  </Chip>
                ))}
                {all.some((e) => e.favorite) && (
                  <Chip on={filter === 'kept'} onClick={() => setFilter(filter === 'kept' ? 'all' : 'kept')} className="!border-transparent">
                    Favourites
                  </Chip>
                )}
                {all.some((e) => e.draft) && (
                  <Chip on={filter === 'draft'} onClick={() => setFilter(filter === 'draft' ? 'all' : 'draft')} className="!border-transparent">
                    Drafts
                  </Chip>
                )}
              </div>
              {tag && (
                <button type="button" onClick={() => setTag(null)} className="flex h-8 items-center gap-1.5 rounded-full bg-accent px-3 text-[0.84rem] text-on-accent">
                  #{tag} <X size={13} aria-hidden />
                  <span className="sr-only">Remove this filter</span>
                </button>
              )}
            </div>
            {months.map(([m, entries], n) => (
              <section key={m} aria-label={monthName(m)} className="glass rise mb-5 px-5 py-6 sm:px-8" style={step(3 + n)}>
                <header className="mb-2 flex items-baseline justify-between gap-4">
                  <h2 className="font-serif text-[1.55rem] font-medium">{monthName(m)}</h2>
                  <span className="t-note">{plural(all.filter((e) => monthOf(e.date) === m).length, 'page')}</span>
                </header>
                <ol className="divide-y">
                  {entries.map((e, i) => (
                    <Line key={e.id} e={e} covered={covered} same={entries[i - 1]?.date === e.date} query={words} onTag={setTag} />
                  ))}
                </ol>
              </section>
            ))}
            {!list.length && (
              <div className="glass rise">
                <Empty small title="No page matches" action={<Button size="sm" onClick={() => (setQuery(''), setTag(null), setFilter('all'))}>Show every page</Button>}>
                  Try a shorter word, or another kind of page.
                </Empty>
              </div>
            )}
            {rest.length > shown && (
              <Button className="glass mx-auto !flex" onClick={() => setShown((n) => n + 60)}>
                Show earlier pages
              </Button>
            )}
          </div>
          <Aside all={all} today={today} covered={covered} tag={tag} onTag={setTag} />
        </div>
      )}
    </>
  );
}

const Meta = ({ e, onTag, className }: { e: JournalEntry; onTag?: (t: string) => void; className?: string }) => (
  <p className={cn('flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[0.82rem]', className)}>
    {e.type !== 'daily' && <span>{ENTRY_TYPE[e.type].label}</span>}
    {e.draft && <span className="text-accent">Draft</span>}
    {e.mood && (
      <span className="inline-flex items-center gap-1.5">
        <MoodFace mood={e.mood} size={16} /> {MOOD[e.mood].label}
      </span>
    )}
    {e.location && (
      <span className="inline-flex items-center gap-1">
        <MapPin size={12} aria-hidden /> {e.location}
      </span>
    )}
    <span>{plural(e.words, 'word')}</span>
    {e.tags.map((t) =>
      onTag ? (
        <button key={t} type="button" onClick={() => onTag(t)} className="relative z-[1] rounded-sm hover:text-ink">
          #{t}
        </button>
      ) : (
        <span key={t}>#{t}</span>
      ),
    )}
  </p>
);

/** The newest page lies open on top. */
function Front({ e, covered }: { e: JournalEntry; covered: boolean }) {
  const own = ownWords(e.text);
  return (
    <article className="paper rise relative grid overflow-hidden transition-transform duration-300 ease-out-soft hover:-translate-y-0.5 md:grid-cols-[minmax(0,1fr)_auto]" style={step(1)}>
      <div className="min-w-0 px-7 py-8 sm:px-10 sm:py-10">
        <p className="font-serif text-[0.98rem] italic opacity-75">{fullDate(e.date)}</p>
        <h2 className="mt-2 font-serif text-[clamp(1.5rem,1.2rem+1vw,2.05rem)] leading-[1.2] font-medium tracking-[-0.012em]">
          <Link to={`/journal/${e.id}`} className="rounded-md after:absolute after:inset-0 after:content-['']">
            {covered ? 'A page of yours' : e.title || excerpt(own, 60) || 'An open page'}
          </Link>
        </h2>
        {!covered && own && (e.title || own.length > 60) && <p className="mt-4 line-clamp-5 max-w-prose font-serif text-[1.1rem] leading-[1.75] opacity-88">{excerpt(own, 460)}</p>}
        <Meta e={e} className="mt-5 opacity-75" />
        <p className="mt-5 inline-flex items-center gap-2 text-[0.92rem] underline decoration-current/30 underline-offset-4">
          {e.draft ? 'Keep writing' : 'Open the page'} <ArrowRight size={15} aria-hidden />
        </p>
      </div>
      {e.coverId && !covered && (
        <div className="relative h-56 md:h-auto md:w-[19rem]">
          <Photo id={e.coverId} alt="" className="absolute inset-0 size-full object-cover" />
        </div>
      )}
    </article>
  );
}

function Line({ e, covered, same, query, onTag }: { e: JournalEntry; covered: boolean; same: boolean; query: string; onTag: (t: string) => void }) {
  const own = ownWords(e.text);
  // while searching, the passage that matched is more useful than the opening
  const word = query.split(/\s+/)[0] ?? '';
  const at = word ? own.toLowerCase().indexOf(word) : -1;
  const from = at > 120 ? own.indexOf(' ', at - 80) + 1 : 0;
  return (
    <li className="group relative grid grid-cols-[3.4rem_minmax(0,1fr)] gap-x-4 py-5 transition sm:grid-cols-[4.2rem_minmax(0,1fr)_auto] sm:gap-x-6">
      <div className="text-center">
        {!same && (
          <>
            <span className="block font-serif text-[1.95rem] leading-none">{dayNumber(e.date)}</span>
            <span className="t-note mt-1 block">{weekdayName(e.date, 'short')}</span>
          </>
        )}
      </div>
      <div className="min-w-0">
        <h3 className="font-serif text-[1.24rem] leading-snug font-medium transition-colors group-hover:text-accent">
          <Link to={`/journal/${e.id}`} className="rounded-md after:absolute after:inset-0 after:content-['']">
            {covered ? ENTRY_TYPE[e.type].label : e.title || excerpt(own, 70) || 'Untitled page'}
          </Link>
          {e.favorite && <Heart size={14} className="ml-2 inline text-rose" fill="currentColor" aria-label="Favourite" />}
        </h3>
        {!covered && own && (e.title || at >= 0) && <p className="mt-1.5 line-clamp-2 font-serif text-[1.02rem] leading-relaxed text-ink-2">{from ? '\u2026' : ''}{excerpt(own.slice(from), 260)}</p>}
        <Meta e={e} onTag={onTag} className="mt-2.5 text-ink-3" />
      </div>
      {e.coverId && !covered && <Photo id={e.coverId} alt="" className="col-start-2 mt-3 h-36 w-full rounded-[12px] object-cover sm:col-start-3 sm:mt-0 sm:h-24 sm:w-36" />}
    </li>
  );
}

function Aside({ all, today, covered, tag, onTag }: { all: JournalEntry[]; today: DateKey; covered: boolean; tag: string | null; onTag: (t: string | null) => void }) {
  const go = useNavigate();
  const days = useMemo(() => new Set(all.map((e) => e.date)), [all]);
  const tags = useMemo(() => {
    const n = new Map<string, number>();
    for (const e of all) for (const t of e.tags) n.set(t, (n.get(t) ?? 0) + 1);
    return [...n].sort((a, b) => b[1] - a[1]).slice(0, 18);
  }, [all]);
  const before = addMonths(monthOf(today), -1);
  const then = MONTHS.includes(before) ? `${before}-${String(Math.min(dayNumber(today), daysInMonth(before))).padStart(2, '0')}` : null;
  const memory = then ? all.find((e) => e.date === then) : undefined;
  const kept = all.filter((e) => e.favorite).length;
  return (
    <aside className="grid gap-5 md:max-xl:grid-cols-2">
      <Panel i={3} title="Days with a page" className="[&_.grid]:gap-0">
        <div className="-mx-1 flex justify-center">
          <MonthPicker
            value={null}
            max={today}
            mark={(d) => days.has(d)}
            onPick={(d) => {
              const page = all.find((e) => e.date === d);
              go(page ? `/journal/${page.id}` : `/journal/new?date=${d}`);
            }}
          />
        </div>
        <dl className="mt-4 flex justify-between gap-4 border-t pt-4 text-center">
          {[
            [all.length, all.length === 1 ? 'page' : 'pages'],
            [all.reduce((n, e) => n + e.words, 0), 'words'],
            [days.size, days.size === 1 ? 'day' : 'days'],
          ].map(([n, label]) => (
            <div key={label} className="flex-1">
              <dt className="sr-only">{label}</dt>
              <dd>
                <span className="t-figure block text-[1.25rem]">{Number(n).toLocaleString('en-US')}</span>
                <span className="t-note">{label}</span>
              </dd>
            </div>
          ))}
        </dl>
      </Panel>
      <Link to="/journal/vault" className="glass rise group flex items-center gap-4 px-5 py-4.5 transition hover:brightness-[1.03]" style={step(4)}>
        <Images size={20} strokeWidth={1.5} className="text-accent" aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block font-serif text-[1.08rem]">Memory vault</span>
          <span className="t-note">{kept ? `${plural(kept, 'page')} kept, with photos and moments` : 'Moments, photos and words worth keeping'}</span>
        </span>
        <ArrowRight size={16} className="text-ink-3 transition group-hover:translate-x-0.5" aria-hidden />
      </Link>
      {memory && !covered && (
        <Panel i={5} title="A month ago today">
          <Link to={`/journal/${memory.id}`} className="block rounded-md">
            <p className="font-serif text-[1.08rem] leading-snug">{memory.title || fullDate(memory.date)}</p>
            <p className="mt-1.5 line-clamp-4 font-serif leading-relaxed text-ink-2 italic">{excerpt(ownWords(memory.text), 220)}</p>
          </Link>
        </Panel>
      )}
      {tags.length > 0 && !covered && (
        <Panel i={6} title="Threads">
          <ul className="flex flex-wrap gap-1.5">
            {tags.map(([t, n]) => (
              <li key={t}>
                <Chip on={tag === t} onClick={() => onTag(tag === t ? null : t)}>
                  {t} <span className="font-mono text-[0.76rem] opacity-70">{n}</span>
                </Chip>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </aside>
  );
}
