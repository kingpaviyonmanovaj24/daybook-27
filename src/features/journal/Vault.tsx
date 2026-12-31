import { ArrowLeft, ArrowRight, Award, ChevronLeft, ChevronRight, Flag, ImagePlus, Images, Pencil, Plus, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useCovered } from './lock';
import { Gate } from './LockScreen';
import { ownWords } from './prompts';
import { put, remove, useData } from '../../data/store';
import { MEMORY_KIND, MEMORY_KINDS } from '../../data/constants';
import type { Memory } from '../../data/types';
import { useToday } from '../../lib/clock';
import { fullDate, mediumDate } from '../../lib/dates';
import { excerpt } from '../../logic/entries';
import { keepsakes, pictures, type Keepsake, type Picture } from '../../logic/vault';
import { Button, IconButton } from '../../ui/button';
import { cn, step } from '../../ui/cn';
import { DateField } from '../../ui/dates';
import { Empty, PageHeader } from '../../ui/display';
import { Chip, Field, Input, Textarea } from '../../ui/forms';
import { ask, Dialog } from '../../ui/overlay';
import { Photo, PhotoButton } from '../../ui/photo';
import { toast, toastUndo } from '../../ui/toast';

type Kind = Memory['kind'];
const TITLE: Record<Kind, { label: string; hint: string }> = {
  memory: { label: 'What do you want to remember?', hint: 'The evening the lights went out' },
  photo: { label: 'Caption', hint: 'What this picture is really of' },
  achievement: { label: 'What did you do?', hint: 'Finished my first open-source fix' },
  moment: { label: 'What happened?', hint: 'The call from college' },
  milestone: { label: 'What did you reach?', hint: 'Ran five kilometres without stopping' },
  quote: { label: 'Who said it?', hint: 'A writer, a friend, a stranger on the bus' },
};

export default function Vault() {
  useEffect(() => {
    document.title = 'Memory vault \u00b7 DAYBOOK 2027';
  }, []);
  return (
    <Gate>
      <Keeping />
    </Gate>
  );
}

function Keeping() {
  const go = useNavigate();
  const t = useData();
  const covered = useCovered();
  const all = useMemo(() => keepsakes(t), [t]);
  const photos = useMemo(() => pictures(t), [t]);
  const [kind, setKind] = useState<Kind | null>(null);
  const [form, setForm] = useState<{ memory?: Memory; kind: Kind } | null>(null);
  const [viewed, setViewed] = useState<string | null>(null);
  const [frame, setFrame] = useState<number | null>(null);
  const count = (k: Kind) => (k === 'photo' ? photos.length : all.filter((x) => x.kind === k).length);
  const list = kind ? all.filter((x) => x.kind === kind) : all;
  const item = all.find((x) => x.id === viewed) ?? null;

  return (
    <>
      <PageHeader
        above={
          <Link to="/journal" className="rise mb-3 inline-flex items-center gap-2 rounded-md text-[0.92rem] text-sky-ink-2 hover:text-sky-ink">
            <ArrowLeft size={16} aria-hidden /> Journal
          </Link>
        }
        title="Memory vault"
        lead="The parts of this year worth coming back to."
      >
        <Button variant="primary" icon={Plus} onClick={() => setForm({ kind: kind ?? 'memory' })}>
          Keep something
        </Button>
      </PageHeader>

      {!all.length && !photos.length ? (
        <div className="paper rise mx-auto max-w-3xl px-7 py-14 text-center sm:px-14">
          <Images size={26} strokeWidth={1.2} className="mx-auto text-accent" aria-hidden />
          <h2 className="mt-4 font-serif text-[1.6rem] leading-snug">Nothing kept yet, and nothing hurried</h2>
          <p className="mx-auto mt-3 max-w-md leading-relaxed opacity-75">When a day gives you something worth keeping, put it here. Favourite journal pages, photos and finished goals find their own way in.</p>
          <ul className="mt-8 flex flex-wrap justify-center gap-2">
            {MEMORY_KINDS.map((k) => (
              <li key={k.id}>
                <button type="button" onClick={() => setForm({ kind: k.id })} className="h-10 rounded-full border border-current/25 px-4.5 font-serif text-[0.98rem] transition hover:border-current/60">
                  {k.label}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <>
          <div role="group" aria-label="Kind of memory" className="glass rise no-bar mb-6 flex gap-1 overflow-x-auto rounded-[18px] p-2" style={step(2)}>
            <Chip on={!kind} onClick={() => setKind(null)} className="!border-transparent">
              Everything
            </Chip>
            {MEMORY_KINDS.filter((k) => count(k.id) > 0 || kind === k.id).map((k) => (
              <Chip key={k.id} on={kind === k.id} onClick={() => setKind(kind === k.id ? null : k.id)} className="!border-transparent">
                {k.plural} <span className="font-mono text-[0.76rem] opacity-70">{count(k.id)}</span>
              </Chip>
            ))}
          </div>

          {kind === 'photo' ? (
            photos.length ? (
              <ul className="columns-2 gap-4 md:columns-3 xl:columns-4">
                {photos.map((p, i) => (
                  <li key={p.id} className="rise mb-4 break-inside-avoid" style={step(3 + Math.min(i, 10))}>
                    <button type="button" onClick={() => setFrame(i)} className="paper group block w-full !rounded-[10px] p-2.5 pb-3 text-left transition duration-300 ease-out-soft hover:-translate-y-0.5">
                      <Photo id={p.id} alt={p.caption} className="min-h-24 w-full rounded-[5px]" />
                      <span className="mt-2.5 block truncate px-1 font-serif text-[0.95rem] italic">{(!covered && p.caption) || mediumDate(p.date)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="glass rise">
                <Empty small title="No photos yet">
                  Every picture you add to a journal page appears here.
                </Empty>
              </div>
            )
          ) : (
            <ul className="gap-5 sm:columns-2 xl:columns-3">
              {list.map((x, i) => (
                <li key={x.id} className="rise mb-5 break-inside-avoid" style={step(3 + Math.min(i, 10))}>
                  <Card x={x} covered={covered && !!x.from && x.from.to.startsWith('/journal')} onOpen={() => (x.from ? go(x.from.to) : setViewed(x.id))} />
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      {item?.memory && (
        <Dialog
          open
          onOpenChange={(o) => !o && setViewed(null)}
          size="lg"
          title={item.kind === 'quote' ? 'A quotation' : item.title || MEMORY_KIND[item.kind].label}
          description={`${MEMORY_KIND[item.kind].label}, ${fullDate(item.date)}`}
          footer={
            <>
              <Button
                variant="ghost"
                icon={Trash2}
                className="mr-auto"
                onClick={async () => {
                  if (!(await ask({ title: 'Take this out of the vault?', body: 'It can be undone for a moment afterwards.', confirm: 'Take out', danger: true }))) return;
                  setViewed(null);
                  toastUndo('Taken out of the vault', remove('memories', item.id));
                }}
              >
                Delete
              </Button>
              <Button icon={Pencil} onClick={() => (setForm({ memory: item.memory!, kind: item.kind }), setViewed(null))}>
                Edit
              </Button>
            </>
          }
        >
          {item.photo && <Photo id={item.photo} alt={item.title} className="mx-auto max-h-[58vh] rounded-[12px]" />}
          {item.kind === 'quote' ? (
            <blockquote className="py-6 text-center font-serif">
              <p className="text-[1.5rem] leading-relaxed whitespace-pre-line italic">{item.text}</p>
              {item.title && <footer className="mt-4 text-ink-2">{item.title}</footer>}
            </blockquote>
          ) : (
            item.text && <p className="mt-5 font-serif text-[1.1rem] leading-[1.8] whitespace-pre-line">{item.text}</p>
          )}
        </Dialog>
      )}
      {frame !== null && photos[frame] && <Frame photos={photos} at={frame} onGo={setFrame} covered={covered} />}
      {form && <KeepDialog key={form.memory?.id ?? form.kind} memory={form.memory} kind={form.kind} onClose={() => setForm(null)} />}
    </>
  );
}

function Card({ x, covered, onOpen }: { x: Keepsake; covered: boolean; onOpen: () => void }) {
  const base = 'block w-full overflow-hidden text-left transition duration-300 ease-out-soft hover:-translate-y-0.5';
  const meta = (
    <span className="mt-3 flex flex-wrap items-center gap-x-3 text-[0.82rem] opacity-75">
      <span>{mediumDate(x.date)}</span>
      {x.from && (
        <span className="inline-flex items-center gap-1">
          {x.from.label} <ArrowRight size={12} aria-hidden />
        </span>
      )}
    </span>
  );
  if (covered)
    return (
      <button type="button" onClick={onOpen} className={cn(base, 'paper px-6 py-6')}>
        <span className="block font-serif text-[1.2rem]">A page of yours</span>
        {meta}
      </button>
    );
  if (x.kind === 'quote')
    return (
      <button type="button" onClick={onOpen} className={cn(base, 'glass px-7 py-8')}>
        <span className="block border-l-2 border-accent pl-5 font-serif text-[1.24rem] leading-[1.6] italic">{excerpt(x.text || x.title, 320)}</span>
        {x.text && x.title && <span className="mt-3 block pl-5.5 text-[0.94rem] text-ink-2">{x.title}</span>}
      </button>
    );
  if ((x.kind === 'achievement' || x.kind === 'milestone') && !x.photo) {
    const Icon = x.kind === 'achievement' ? Award : Flag;
    return (
      <button type="button" onClick={onOpen} className={cn(base, 'glass flex gap-4 px-6 py-6')}>
        <Icon size={22} strokeWidth={1.4} className="mt-0.5 shrink-0" style={{ color: 'var(--milestone)' }} aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block font-serif text-[1.2rem] leading-snug">{x.title || excerpt(ownWords(x.text), 80)}</span>
          {x.title && x.text && <span className="mt-2 line-clamp-4 block leading-relaxed text-ink-2">{excerpt(ownWords(x.text), 240)}</span>}
          {meta}
        </span>
      </button>
    );
  }
  const own = ownWords(x.text);
  return (
    <button type="button" onClick={onOpen} className={cn(base, 'paper', x.kind === 'photo' && '!rounded-[10px] p-3 pb-4')}>
      {x.photo && <Photo id={x.photo} alt="" className={cn('max-h-[26rem] min-h-32 w-full object-cover', x.kind === 'photo' && 'rounded-[5px]')} />}
      <span className={cn('block', x.kind === 'photo' ? 'px-1.5 pt-3' : 'px-6 py-6')}>
        {(x.title || !own) && <span className={cn('block font-serif text-[1.24rem] leading-snug', x.kind === 'photo' && 'text-[1.05rem] italic')}>{x.title || MEMORY_KIND[x.kind].label}</span>}
        {own && x.kind !== 'photo' && <span className={cn('line-clamp-6 block font-serif text-[1.02rem] leading-[1.75] opacity-85', x.title && 'mt-2.5')}>{excerpt(own, 380)}</span>}
        {meta}
      </span>
    </button>
  );
}

/** One picture at a time, with the arrow keys to move through the year. */
function Frame({ photos, at, onGo, covered }: { photos: Picture[]; at: number; onGo: (i: number | null) => void; covered: boolean }) {
  const p = photos[at]!;
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      const to = e.key === 'ArrowRight' ? at + 1 : e.key === 'ArrowLeft' ? at - 1 : -1;
      if (photos[to]) onGo(to);
    };
    addEventListener('keydown', keys);
    return () => removeEventListener('keydown', keys);
  }, [at, photos, onGo]);
  return (
    <Dialog open onOpenChange={(o) => !o && onGo(null)} size="xl" title={fullDate(p.date)} description={covered ? undefined : p.caption || undefined}>
      <Photo key={p.id} id={p.id} alt={p.caption} className="mx-auto max-h-[64vh] rounded-[12px]" />
      <div className="mt-4 flex items-center justify-between gap-3">
        <IconButton icon={ChevronLeft} label="Newer photo" disabled={at === 0} onClick={() => onGo(at - 1)} />
        <span className="flex items-center gap-4">
          <span className="font-mono text-[0.84rem] text-ink-3">
            {at + 1} of {photos.length}
          </span>
          {p.from && (
            <Link to={p.from.to} className="inline-flex items-center gap-1.5 rounded-md text-[0.9rem] underline decoration-line underline-offset-4 hover:decoration-current">
              {p.from.label}
            </Link>
          )}
        </span>
        <IconButton icon={ChevronRight} label="Older photo" disabled={at === photos.length - 1} onClick={() => onGo(at + 1)} />
      </div>
    </Dialog>
  );
}

function KeepDialog({ memory, kind: first, onClose }: { memory?: Memory; kind: Kind; onClose: () => void }) {
  const today = useToday();
  const [kind, setKind] = useState<Kind>(first);
  const [title, setTitle] = useState(memory?.title ?? '');
  const [text, setText] = useState(memory?.text ?? '');
  const [date, setDate] = useState(memory?.date ?? today);
  const [mediaId, setMedia] = useState(memory?.mediaId ?? null);
  const quote = kind === 'quote';
  const ready = kind === 'photo' ? !!mediaId : quote ? !!text.trim() : !!(title.trim() || text.trim() || mediaId);
  const touched = title !== (memory?.title ?? '') || text !== (memory?.text ?? '') || mediaId !== (memory?.mediaId ?? null);
  const save = () => {
    put('memories', { ...(memory ?? { entryId: null }), kind, title: title.trim(), text: text.trim(), date, mediaId });
    onClose();
    toast(memory ? 'Saved' : 'Kept in the vault', { kind: 'done' });
  };
  const titleField = (
    <Field label={TITLE[kind].label} optional={quote || kind === 'photo'}>
      <Input autoFocus={!quote && !memory} value={title} maxLength={300} onChange={(e) => setTitle(e.target.value)} placeholder={TITLE[kind].hint} />
    </Field>
  );
  return (
    <Dialog
      open
      onOpenChange={async (o) => {
        if (o) return;
        if (touched && !(await ask({ title: 'Leave without keeping it?', body: 'What you wrote here has not been saved.', confirm: 'Leave', cancel: 'Stay', danger: true }))) return;
        onClose();
      }}
      title={memory ? 'Edit this memory' : 'Keep something'}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" disabled={!ready} onClick={save}>
            {memory ? 'Save' : 'Keep it'}
          </Button>
        </>
      }
    >
      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (ready) save();
        }}
      >
        <div role="group" aria-label="Kind" className="flex flex-wrap gap-1.5">
          {MEMORY_KINDS.map((k) => (
            <Chip key={k.id} on={kind === k.id} onClick={() => setKind(k.id)}>
              {k.label}
            </Chip>
          ))}
        </div>
        {!quote && titleField}
        <Field label={quote ? 'The words' : 'In your words'} optional={!quote}>
          <Textarea autoFocus={quote && !memory} value={text} maxLength={20000} minRows={quote ? 3 : 5} onChange={(e) => setText(e.target.value)} className="font-serif text-[1.06rem] leading-relaxed" placeholder={quote ? 'Copy them exactly' : 'Details fade first. Write those down.'} />
        </Field>
        {quote && titleField}
        {!quote &&
          (mediaId ? (
            <div className="relative overflow-hidden rounded-[14px]">
              <Photo id={mediaId} alt="" className="max-h-72 w-full object-cover" />
              <div className="absolute right-3 bottom-3 flex gap-2">
                <PhotoButton onPhoto={(p) => setMedia(p.id)} className="h-9 rounded-control bg-black/55 px-3.5 text-[0.84rem] text-white backdrop-blur-sm hover:bg-black/70">
                  Change
                </PhotoButton>
                <button type="button" onClick={() => setMedia(null)} className="h-9 rounded-control bg-black/55 px-3.5 text-[0.84rem] text-white backdrop-blur-sm hover:bg-black/70">
                  Remove
                </button>
              </div>
            </div>
          ) : (
            <PhotoButton onPhoto={(p) => setMedia(p.id)} className="flex h-20 w-full items-center justify-center gap-2.5 rounded-[14px] border border-dashed border-ink-3/40 text-ink-2 transition hover:bg-well hover:text-ink">
              <ImagePlus size={18} strokeWidth={1.6} aria-hidden /> Add a photo
            </PhotoButton>
          ))}
        <Field label="When" group>
          <DateField value={date} max={today} quick={false} onChange={(d) => d && setDate(d)} label="Date of this memory" />
        </Field>
        <button type="submit" className="hidden" />
      </form>
    </Dialog>
  );
}
