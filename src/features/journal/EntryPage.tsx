import { EditorContent } from '@tiptap/react';
import { ArrowLeft, ArrowRight, Check, Heart, ImagePlus, Info, MapPin, Maximize2, Minimize2, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router';
import { dropUnanswered, Tools, usePage } from './editor';
import { Gate } from './LockScreen';
import { ownWords, promptHtml, PROMPTS, TITLE_HINT } from './prompts';
import { setRoom, useRoom } from '../../app/room';
import { MoodFace } from '../health/forms';
import { setMood } from '../../logic/actions';
import { blankEntry, countWords, dailyEntry } from '../../logic/entries';
import { useSync } from '../../sync/state';
import { data, newId, patch, put, remove, rows, useData, useRow, useSaveState, useSettings, type Draft } from '../../data/store';
import { ENTRY_TYPE, ENTRY_TYPES, MOOD, MOODS } from '../../data/constants';
import type { JournalEntry } from '../../data/types';
import { local as localTime, useToday } from '../../lib/clock';
import { clockTime, fullDate, inYear, isDateKey, mediumDate } from '../../lib/dates';
import { Button, IconButton } from '../../ui/button';
import { cn } from '../../ui/cn';
import { DateField } from '../../ui/dates';
import { Empty } from '../../ui/display';
import { Field, Input, Select, TagInput, Textarea } from '../../ui/forms';
import { ask, Sheet, Tip } from '../../ui/overlay';
import { Photo, PhotoButton } from '../../ui/photo';
import { toast, toastUndo } from '../../ui/toast';

type Entry = JournalEntry | Draft<'journal_entries'>;

export default function EntryPage() {
  return (
    <Gate>
      <Open />
    </Gate>
  );
}

function Open() {
  const { id = 'new' } = useParams();
  const [params] = useSearchParams();
  const today = useToday();
  const go = useNavigate();
  const row = useRow('journal_entries', id === 'new' ? null : id);
  // a new page knows its own name before it is first saved, so saving never disturbs the writing
  const fresh = useRef<{ sign: string; id: string } | null>(null);
  if (id === 'new') {
    const asked = params.get('date');
    const date = isDateKey(asked) && inYear(asked) && asked <= today ? asked : today;
    const kind = ENTRY_TYPES.find((t) => t.id === params.get('type'))?.id ?? 'daily';
    const sign = `${date}:${kind}:${params.get('another') ?? ''}`;
    const known = kind === 'daily' && !params.has('another') ? dailyEntry(date) : undefined;
    if (known && known.id !== fresh.current?.id) return <Navigate to={`/journal/${known.id}`} replace />;
    if (fresh.current?.sign !== sign) fresh.current = { sign, id: newId() };
    return <Writer key={fresh.current.id} id={fresh.current.id} start={blankEntry(date, { type: kind, draft: true, tags: params.get('tag') ? [params.get('tag')!] : [] })} />;
  }
  if (!row) return <Missing onLeave={() => go('/journal')} />;
  return <Writer key={row.id} id={row.id} start={row} />;
}

function Missing({ onLeave }: { onLeave: () => void }) {
  useEffect(() => {
    document.title = 'Page not found \u00b7 DAYBOOK 2027';
  }, []);
  return (
    <div className="glass mx-auto mt-24 max-w-lg">
      <Empty title="This page is not in the journal" action={<Button onClick={onLeave}>Open the journal</Button>}>
        It may have been deleted, or the address is incomplete.
      </Empty>
    </div>
  );
}

function Writer({ id, start }: { id: string; start: Entry }) {
  const go = useNavigate();
  const s = useSettings();
  const row = useRow('journal_entries', id);
  const [local, setLocal] = useState<Entry>(start);
  const latest = useRef<Entry>(start);
  const gone = useRef(false);
  const e: Entry = row ?? local;
  const quiet = useRoom((r) => r.quiet);
  const [details, setDetails] = useState(false);

  useEffect(() => {
    // the title stays out of the browser's history
    document.title = 'A page of the journal \u00b7 DAYBOOK 2027';
    setRoom({ alone: true });
    const leave = (ev: KeyboardEvent) => ev.key === 'Escape' && setRoom({ quiet: false });
    addEventListener('keydown', leave);
    return () => {
      setRoom({ alone: false, quiet: false });
      removeEventListener('keydown', leave);
    };
  }, []);

  /** Nothing is stored until there is something to store; from then on every change is. */
  const change = useCallback(
    (c: Partial<JournalEntry>) => {
      if (gone.current) return;
      if (data().journal_entries[id]) return void patch('journal_entries', id, c);
      const next = { ...latest.current, ...c };
      latest.current = next;
      setLocal(next);
      if (next.words > 0 || next.title.trim() || next.coverId) {
        put('journal_entries', { ...next, id });
        go(`/journal/${id}`, { replace: true, state: { stay: true } });
      }
    },
    [id, go],
  );

  const waiting = useRef<Partial<JournalEntry>>({});
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [typing, setTyping] = useState(false);
  const flush = useCallback(() => {
    clearTimeout(timer.current);
    if (!Object.keys(waiting.current).length) return;
    const c = waiting.current;
    waiting.current = {};
    setTyping(false);
    change(c);
  }, [change]);
  const later = (c: Partial<JournalEntry>) => {
    waiting.current = { ...waiting.current, ...c };
    setTyping(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, 450);
  };
  useEffect(() => {
    const hide = () => document.visibilityState === 'hidden' && flush();
    document.addEventListener('visibilitychange', hide);
    addEventListener('blur', flush);
    addEventListener('pagehide', flush);
    return () => {
      document.removeEventListener('visibilitychange', hide);
      removeEventListener('blur', flush);
      removeEventListener('pagehide', flush);
      flush();
    };
  }, [flush]);

  const written = useRef(start.html);
  const editor = usePage({
    html: start.html || (s.journalStart === 'guided' && !start.title ? promptHtml(start.type) : ''),
    hint: start.type === 'daily' ? 'Begin anywhere. No one else is reading.' : 'Begin anywhere',
    onChange: ({ html, text }) => {
      written.current = html;
      later({ html, text, words: countWords(ownWords(text)) });
    },
  });
  // the same page changed in another tab, or by a quick line from elsewhere
  useEffect(() => {
    if (editor && row && row.html !== written.current && !editor.isFocused && !Object.keys(waiting.current).length) {
      written.current = row.html;
      editor.commands.setContent(row.html, { emitUpdate: false });
    }
  }, [row, editor]);

  const [title, setTitle] = useState(start.title);
  const blank = !e.html && !title;
  const saveState = useSaveState((x) => x.state);
  const status = typing || saveState === 'saving' ? 'Saving' : saveState === 'failed' ? 'Not saved yet' : row ? 'Saved' : '';
  const finish = () => {
    if (editor) dropUnanswered(editor);
    flush();
    if (data().journal_entries[id]) {
      if (e.draft) toast('Page kept', { kind: 'done', detail: `${ENTRY_TYPE[e.type].label}, ${mediumDate(e.date)}` });
      change({ draft: false });
    }
    go('/journal');
  };
  const drop = async () => {
    if (!(await ask({ title: 'Delete this page?', body: title ? `\u201c${title}\u201d and everything on it.` : 'Everything written on it goes too.', confirm: 'Delete', danger: true }))) return;
    clearTimeout(timer.current);
    waiting.current = {};
    gone.current = true;
    go('/journal');
    toastUndo('Page deleted', remove('journal_entries', id));
  };
  const panel = <Details e={e} onChange={change} onDelete={row ? () => void drop() : undefined} />;

  return (
    <div className={cn('mx-auto pt-[4.3rem] transition-[max-width] duration-500 ease-out-soft lg:pt-6', quiet ? 'max-w-[52rem]' : 'max-w-[74rem]')}>
      {!quiet && (
        <Link to="/journal" className="rise mb-4 inline-flex items-center gap-2 rounded-md text-[0.92rem] text-sky-ink-2 hover:text-sky-ink">
          <ArrowLeft size={16} aria-hidden /> Journal
        </Link>
      )}
      <div className={cn('grid items-start gap-6', !quiet && 'xl:grid-cols-[minmax(0,1fr)_17.5rem]')}>
        <div className="mx-auto w-full max-w-[52rem] min-w-0">
          <div className="glass sticky top-3 z-10 mb-4 flex items-center gap-2 rounded-[15px] px-2 py-1 max-lg:fixed max-lg:inset-x-2 max-lg:top-auto max-lg:bottom-2 max-lg:z-40 max-lg:mb-0 max-lg:!bg-solid">
            {editor && <Tools editor={editor} />}
            <span className="flex-1" />
            <span role="status" className={cn('t-note shrink-0 max-sm:hidden', saveState === 'failed' && 'text-danger')}>
              {status}
            </span>
            <span className="xl:hidden">
              <IconButton icon={Info} label="About this page" onClick={() => setDetails(true)} />
            </span>
            <span className="max-lg:hidden">
              <IconButton icon={quiet ? Minimize2 : Maximize2} label={quiet ? 'Bring everything back (Esc)' : 'Only the page'} onClick={() => setRoom({ quiet: !quiet })} />
            </span>
            <Button size="sm" variant="primary" icon={Check} onClick={finish}>
              {e.draft ? 'Finish' : 'Done'}
            </Button>
          </div>

          <article className="paper rise overflow-hidden" aria-label={title || fullDate(e.date)}>
            {e.coverId && (
              <div className="group relative h-64 sm:h-80">
                <Photo id={e.coverId} alt="" className="size-full object-cover" />
                <div className="absolute right-4 bottom-4 flex gap-2 transition lg:opacity-0 lg:group-focus-within:opacity-100 lg:group-hover:opacity-100">
                  <PhotoButton onPhoto={(p) => change({ coverId: p.id })} className="h-9 rounded-control bg-black/50 px-3.5 text-[0.84rem] text-white backdrop-blur-sm hover:bg-black/65">
                    Change
                  </PhotoButton>
                  <button type="button" onClick={() => change({ coverId: null })} className="h-9 rounded-control bg-black/50 px-3.5 text-[0.84rem] text-white backdrop-blur-sm hover:bg-black/65">
                    Remove
                  </button>
                </div>
              </div>
            )}
            <header className="px-6 pt-9 sm:px-14 sm:pt-12">
              <h1 className="sr-only">{title || `A page for ${fullDate(e.date)}`}</h1>
              <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[0.95rem] opacity-75">
                <span className="font-serif italic">{fullDate(e.date)}</span>
                {row && <span className="font-mono text-[0.82rem]">{clockTime(localTime(row.createdAt).time, s.timeFormat)}</span>}
                {e.location && (
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin size={13} aria-hidden /> {e.location}
                  </span>
                )}
                {e.mood && (
                  <span className="inline-flex items-center gap-1.5">
                    <MoodFace mood={e.mood} size={18} /> {MOOD[e.mood].label}
                  </span>
                )}
              </p>
              <Textarea
                bare
                minRows={1}
                maxLength={300}
                value={title}
                aria-label="Title"
                placeholder={TITLE_HINT[e.type]}
                onChange={(ev) => {
                  const t = ev.target.value.replace(/\n/g, ' ');
                  setTitle(t);
                  later({ title: t });
                }}
                onKeyDown={(ev) => {
                  if (ev.key === 'Enter' || (ev.key === 'ArrowDown' && ev.currentTarget.selectionStart === title.length)) {
                    ev.preventDefault();
                    editor?.commands.focus('start');
                  }
                }}
                className="mt-3 font-serif text-[clamp(1.6rem,1.2rem+1.5vw,2.25rem)] leading-[1.25] font-medium tracking-[-0.015em] text-paper-ink placeholder:text-paper-ink/60"
              />
              {blank && PROMPTS[e.type] && editor?.isEmpty && (
                <p className="mt-4 text-[0.92rem] text-paper-ink/75">
                  Write freely, or{' '}
                  <button
                    type="button"
                    onClick={() => {
                      editor.commands.setContent(promptHtml(e.type));
                      editor.commands.focus(2 + PROMPTS[e.type]![0]!.length + 1);
                    }}
                    className="rounded-md underline decoration-current/40 underline-offset-4 transition hover:decoration-current"
                  >
                    let {PROMPTS[e.type]!.length} questions guide you
                  </button>
                  .
                </p>
              )}
            </header>
            <div className={cn('mt-6 px-6 pb-20 sm:px-14', s.journalLines && 'paper-lined')} onClick={(ev) => ev.target === ev.currentTarget && editor?.commands.focus('end')}>
              <EditorContent editor={editor} />
            </div>
            <footer className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t px-6 py-4 text-[0.84rem] sm:px-14" style={{ borderColor: 'var(--paper-line)' }}>
              <span className="font-mono opacity-70">
                {e.words.toLocaleString('en-US')} {e.words === 1 ? 'word' : 'words'}
              </span>
              {row && <span className="opacity-70">last touched {clockTime(localTime(row.updatedAt).time, s.timeFormat)}, {mediumDate(localTime(row.updatedAt).key)}</span>}
              {e.tags.map((t) => (
                <span key={t} className="opacity-70">
                  #{t}
                </span>
              ))}
            </footer>
          </article>
          {!quiet && <Neighbours id={id} />}
        </div>
        {!quiet && (
          <aside className="glass rise sticky top-16 p-5 max-xl:hidden" aria-label="About this page">
            {panel}
          </aside>
        )}
      </div>
      <Sheet open={details} onOpenChange={setDetails} title="About this page">
        {panel}
      </Sheet>
    </div>
  );
}

function Details({ e, onChange, onDelete }: { e: Entry; onChange: (c: Partial<JournalEntry>) => void; onDelete?: () => void }) {
  const today = useToday();
  const connected = useSync((s) => s.status !== 'off');
  const table = useData((s) => s.journal_entries);
  const all = useMemo(() => rows<'journal_entries'>(table), [table]);
  const tags = useMemo(() => [...new Set(all.flatMap((x) => x.tags))], [all]);
  const places = useMemo(() => [...new Set(all.map((x) => x.location).filter(Boolean))], [all]);
  return (
    <div className="space-y-5">
      <Field label="Kind" group>
        <Select value={e.type} onChange={(type) => onChange({ type })} options={ENTRY_TYPES} label="Kind of page" />
      </Field>
      <Field label="Day" group>
        <DateField value={e.date} max={today} onChange={(d) => d && onChange({ date: d })} label="Day of this page" quick={false} />
      </Field>
      <Field label="Mood" group>
        <div role="radiogroup" aria-label="Mood of this page" className="-mx-1 flex justify-between">
          {MOODS.map((m) => (
            <Tip key={m.id} label={m.label}>
              <button
                type="button"
                role="radio"
                aria-checked={e.mood === m.id}
                aria-label={m.label}
                onClick={() => {
                  const mood = e.mood === m.id ? null : m.id;
                  onChange({ mood });
                  // the first mood of a day is the day's mood too
                  if (mood && e.type === 'daily' && !data().mood_logs[`mood:${e.date}`]) setMood(e.date, mood);
                }}
                className={cn('grid size-8 place-items-center rounded-full transition hover:scale-110', e.mood === m.id ? 'bg-well-2 ring-1 ring-accent' : e.mood && 'opacity-45')}
              >
                <MoodFace mood={m.id} size={24} />
              </button>
            </Tip>
          ))}
        </div>
      </Field>
      <Field label="Where" optional>
        <Location saved={e.location} places={places} onSave={(location) => onChange({ location })} />
      </Field>
      <Field label="Tags" group optional>
        <TagInput value={e.tags} onChange={(t) => onChange({ tags: t })} suggestions={tags} label="Tags" />
      </Field>
      <div className="space-y-1.5 border-t pt-4">
        <PhotoButton onPhoto={(p) => onChange({ coverId: p.id })} className="flex h-10 w-full items-center gap-2.5 rounded-control px-3 text-left text-[0.9rem] transition hover:bg-well">
          <ImagePlus size={17} strokeWidth={1.7} className="text-ink-3" aria-hidden /> {e.coverId ? 'Change the cover' : 'Add a cover photo'}
        </PhotoButton>
        <button type="button" aria-pressed={e.favorite} onClick={() => onChange({ favorite: !e.favorite })} className="flex h-10 w-full items-center gap-2.5 rounded-control px-3 text-left text-[0.9rem] transition hover:bg-well">
          <Heart size={17} strokeWidth={1.7} className={e.favorite ? 'text-rose' : 'text-ink-3'} fill={e.favorite ? 'currentColor' : 'none'} aria-hidden /> {e.favorite ? 'In the memory vault' : 'Keep in the memory vault'}
        </button>
        {onDelete && (
          <button type="button" onClick={onDelete} className="flex h-10 w-full items-center gap-2.5 rounded-control px-3 text-left text-[0.9rem] text-ink-2 transition hover:bg-well hover:text-danger">
            <Trash2 size={17} strokeWidth={1.7} aria-hidden /> Delete this page
          </button>
        )}
      </div>
      <p className="t-note border-t pt-4">{connected ? 'Kept on this device and in your own Google Drive, in a folder only Daybook can open.' : 'Only on this device. Nothing here is sent anywhere.'}</p>
    </div>
  );
}

function Location({ saved, places, onSave }: { saved: string; places: string[]; onSave: (v: string) => void }) {
  const [text, setText] = useState(saved);
  useEffect(() => setText(saved), [saved]);
  return (
    <>
      <Input value={text} list="places" maxLength={120} placeholder="City, room, bus stop" onChange={(e) => setText(e.target.value)} onBlur={() => text.trim() !== saved && onSave(text.trim())} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
      <datalist id="places">
        {places.map((p) => (
          <option key={p} value={p} />
        ))}
      </datalist>
    </>
  );
}

/** Turns the page: the ones written just before and just after. */
function Neighbours({ id }: { id: string }) {
  const table = useData((s) => s.journal_entries);
  const list = useMemo(() => rows<'journal_entries'>(table).slice().sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.createdAt < b.createdAt ? -1 : 1)), [table]);
  const i = list.findIndex((x) => x.id === id);
  const before = i < 0 ? list.at(-1) : list[i - 1];
  const after = i < 0 ? undefined : list[i + 1];
  if (!before && !after) return null;
  const turn = (x: JournalEntry | undefined, label: ReactNode, right?: boolean) =>
    x ? (
      <Link to={`/journal/${x.id}`} className={cn('glass flex min-w-0 flex-1 flex-col gap-0.5 rounded-[16px] px-5 py-3.5 transition hover:brightness-[1.03]', right && 'items-end text-right')}>
        <span className="t-note flex items-center gap-1.5">{label}</span>
        <span className="max-w-full truncate font-serif">{x.title || fullDate(x.date)}</span>
      </Link>
    ) : (
      <span className="flex-1" />
    );
  return (
    <nav aria-label="Other pages" className="rise mt-5 flex gap-4 max-lg:mb-16">
      {turn(before, <><ArrowLeft size={13} aria-hidden /> Earlier</>)}
      {turn(after, <>Later <ArrowRight size={13} aria-hidden /></>, true)}
    </nav>
  );
}
