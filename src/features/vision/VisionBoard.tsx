import './board.css';
import { Briefcase, Flag, Image, LayoutGrid, MapPin, Maximize2, Minimize2, Plus, Quote, Target, type LucideIcon } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Board } from './Board';
import { Face } from './Face';
import { ItemDialog, type Card } from './ItemDialog';
import { setRoom, useRoom } from '../../app/room';
import { build, patch, put, remove, useRows, write } from '../../data/store';
import { VISION_AREAS, VISION_KIND, VISION_KINDS } from '../../data/constants';
import type { VisionItem } from '../../data/types';
import { BOARD, freeSpot, tidied } from '../../logic/board';
import { Button } from '../../ui/button';
import { cn, step } from '../../ui/cn';
import { PageHeader } from '../../ui/display';
import { Chip, Segmented } from '../../ui/forms';
import { Menu } from '../../ui/overlay';
import { keepPhoto } from '../../ui/photo';
import { toast, toastUndo } from '../../ui/toast';
import { usePhone } from '../../ui/useMedia';

type Kind = VisionItem['kind'];
const ICON: Record<Kind, LucideIcon> = { image: Image, quote: Quote, goal: Target, destination: MapPin, career: Briefcase, milestone: Flag };
const SIZE: Record<Kind, [w: number, h: number]> = { image: [280, 230], quote: [310, 200], goal: [280, 230], destination: [320, 270], career: [300, 190], milestone: [260, 160] };
const layer = (items: VisionItem[]) => Math.max(0, ...items.map((i) => i.z)) + 1;

export default function VisionBoard() {
  const all = useRows('vision_board_items');
  // the order of the page never changes while cards are moved, only which one lies on top
  const items = useMemo(() => all.slice().sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1)), [all]);
  const latest = useRef(items);
  latest.current = items;
  const [area, setArea] = useState<VisionItem['area'] | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [form, setForm] = useState<{ item?: VisionItem; kind: Kind } | null>(null);
  const [view, setView] = useState<'cards' | 'board'>('cards');
  const phone = usePhone();
  const quiet = useRoom((r) => r.quiet);
  /** What the board looked like before each change, for Ctrl Z. */
  const past = useRef<VisionItem[][]>([]);
  const remember = (before: VisionItem[]) => void (past.current = [...past.current.slice(-40), before]);

  useEffect(() => {
    document.title = 'Vision Board \u00b7 DAYBOOK 2027';
    return () => setRoom({ quiet: false, alone: false });
  }, []);

  const change = useCallback((item: VisionItem, to: Partial<VisionItem>) => {
    remember([item]);
    const top = layer(latest.current);
    patch('vision_board_items', item.id, { ...to, z: item.z === top - 1 ? item.z : top });
  }, []);
  const back = useCallback((item: VisionItem) => {
    remember([item]);
    patch('vision_board_items', item.id, { z: Math.min(...latest.current.map((i) => i.z)) - 1 });
  }, []);
  const drop = useCallback((item: VisionItem) => {
    setSelected(null);
    setForm(null);
    toastUndo('Taken down', remove('vision_board_items', item.id));
  }, []);
  const undo = () => {
    const before = past.current.pop()?.filter((r) => latest.current.some((i) => i.id === r.id));
    if (before?.length) write([{ table: 'vision_board_items', put: before.map((r) => build('vision_board_items', r)) }]);
  };

  /** Hangs a new card where there is room, or where it was dropped. */
  const hang = useCallback((card: Card, photo?: { width: number; height: number }, at?: { x: number; y: number }) => {
    let [w, h] = SIZE[card.kind];
    if (card.kind === 'image' && photo) {
      // the card takes the shape of the photo, at about the same area whichever way it was held
      const ratio = Math.min(2.4, Math.max(0.5, photo.width / photo.height));
      const inner = Math.sqrt(58_000 * ratio);
      w = Math.round(inner + 22);
      h = Math.round(inner / ratio + 22 + (card.title ? 34 : 0));
    } else if (card.mediaId && card.kind !== 'destination') h += 130;
    const spot = at ? { x: Math.min(BOARD - w - 8, Math.max(8, at.x - w / 2)), y: Math.max(8, at.y - h / 2) } : freeSpot(latest.current, w, h);
    const tilt = Math.round((Math.random() * 4.4 - 2.2) * 10) / 10;
    const made = put('vision_board_items', { ...card, ...spot, w, h, tilt, z: layer(latest.current) });
    setSelected(made.id);
    return made;
  }, []);
  const pinPhotos = useCallback(
    async (files: File[], at?: { x: number; y: number }) => {
      for (const [i, f] of files.entries()) {
        const p = await keepPhoto(f);
        if (p) hang({ kind: 'image', area: area ?? 'lifestyle', title: '', text: '', mediaId: p.id, goalId: null, paper: 'ivory' }, p, at && { x: at.x + i * 40, y: at.y + i * 40 });
      }
    },
    [hang, area],
  );

  useEffect(() => {
    const typing = (t: EventTarget | null) => t instanceof HTMLElement && !!t.closest('input, textarea, [contenteditable], [role=dialog]');
    const paste = (e: ClipboardEvent) => {
      const files = [...(e.clipboardData?.files ?? [])].filter((f) => f.type.startsWith('image/'));
      if (files.length && !typing(e.target)) void pinPhotos(files);
    };
    const keys = (e: KeyboardEvent) => {
      if (typing(e.target)) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if (e.key === 'Escape') {
        setRoom({ quiet: false, alone: false });
        setSelected(null);
      }
    };
    addEventListener('paste', paste);
    addEventListener('keydown', keys);
    return () => {
      removeEventListener('paste', paste);
      removeEventListener('keydown', keys);
    };
  }, [pinPhotos]);

  const tidy = () => {
    remember(items);
    write([{ table: 'vision_board_items', put: tidied(items).map((r) => build('vision_board_items', r)) }]);
    toast('Tidied up', { action: { label: 'Undo', run: undo } });
  };
  const used = VISION_AREAS.filter((a) => items.some((i) => i.area === a.id));
  const shown = area ? items.filter((i) => i.area === area) : items;
  const cards = phone && view === 'cards';

  return (
    <>
      {!quiet && (
        <PageHeader title="Vision Board" lead="What the year looks like when it goes well. Look at it often.">
          {items.length > 1 && !cards && (
            <Button icon={LayoutGrid} className="glass" onClick={tidy}>
              Tidy up
            </Button>
          )}
          {items.length > 0 && !phone && (
            <Button icon={Maximize2} className="glass" onClick={() => (setRoom({ quiet: true, alone: true }), setSelected(null))}>
              Step back
            </Button>
          )}
          <Menu
            trigger={
              <Button variant="primary" icon={Plus}>
                Pin something
              </Button>
            }
            items={VISION_KINDS.map((k) => ({ label: k.label, icon: ICON[k.id], onSelect: () => setForm({ kind: k.id }) }))}
          />
        </PageHeader>
      )}
      {quiet && (
        <div className="fixed top-4 right-6 z-30">
          <Button icon={Minimize2} className="glass" onClick={() => setRoom({ quiet: false, alone: false })}>
            Come back
          </Button>
        </div>
      )}
      {!quiet && items.length > 0 && (used.length > 1 || phone) && (
        <div className="mb-4 flex flex-wrap items-center gap-3">
          {used.length > 1 && (
            <div role="group" aria-label="Part of life" className="glass rise no-bar flex max-w-full gap-1 overflow-x-auto rounded-[18px] p-1.5" style={step(1)}>
              <Chip on={!area} onClick={() => setArea(null)} className="!border-transparent">
                Everything
              </Chip>
              {used.map((a) => (
                <Chip key={a.id} on={area === a.id} onClick={() => setArea(area === a.id ? null : a.id)} className="!border-transparent">
                  {a.label}
                </Chip>
              ))}
            </div>
          )}
          {phone && (
            <div className="glass rise rounded-[14px] p-1" style={step(2)}>
              <Segmented value={view} onChange={setView} options={[{ id: 'cards', label: 'Cards' }, { id: 'board', label: 'Board' }]} label="How to see the board" size="sm" />
            </div>
          )}
        </div>
      )}

      {!items.length ? (
        <div className="glass board-frame rise" style={step(2)}>
          <div className="board linen grid min-h-[34rem] place-items-center px-6 py-14 text-center">
            <div className="max-w-xl">
              <h2 className="font-serif text-[clamp(1.5rem,1.2rem+1.2vw,2.1rem)] leading-snug font-medium">What do you want to see every morning?</h2>
              <p className="mt-3 leading-relaxed text-ink-2">Pin a place, a sentence, a photo, a version of your work you want to grow into. Drag things around until it feels like yours.</p>
              <ul className="mt-8 flex flex-wrap justify-center gap-2.5">
                {VISION_KINDS.map((k) => {
                  const Icon = ICON[k.id];
                  return (
                    <li key={k.id}>
                      <button type="button" onClick={() => setForm({ kind: k.id })} className="flex h-11 items-center gap-2.5 rounded-control border border-line bg-solid px-4.5 transition hover:-translate-y-0.5 hover:shadow-[0_10px_18px_-12px_var(--shade)]">
                        <Icon size={16} strokeWidth={1.6} className="text-accent" aria-hidden /> {VISION_KIND[k.id].label}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        </div>
      ) : cards ? (
        <Wall items={shown} onOpen={(i) => setForm({ item: i, kind: i.kind })} />
      ) : (
        <div className={cn('glass board-frame rise', quiet && 'mt-4')} style={step(3)}>
          <Board items={items} area={area} selected={selected} onSelect={setSelected} onEdit={(item) => setForm({ item, kind: item.kind })} onDelete={drop} onPlace={change} onBack={back} onPhotos={(f, at) => void pinPhotos(f, at)} smallest={phone ? 0.62 : 0} />
        </div>
      )}
      {!quiet && items.length > 0 && !cards && <p className="rise mt-3 text-center text-[0.86rem] text-sky-ink-2 max-lg:hidden" style={step(4)}>Drag to move. Drop or paste a photo to pin it. Ctrl Z takes back a move.</p>}

      {form && (
        <ItemDialog
          key={form.item?.id ?? form.kind}
          item={form.item}
          kind={form.kind}
          area={area}
          onClose={() => setForm(null)}
          onDelete={form.item && (() => drop(form.item!))}
          onSave={(card, photo) => {
            if (form.item) patch('vision_board_items', form.item.id, card);
            else hang(card, photo);
            setForm(null);
          }}
        />
      )}
    </>
  );
}

/** The board on a phone: every card at a size that can be read, hung a little left and a little right. */
function Wall({ items, onOpen }: { items: VisionItem[]; onOpen: (i: VisionItem) => void }) {
  const list = useRef<HTMLUListElement>(null);
  const [room, setRoomFor] = useState(300);
  useLayoutEffect(() => {
    const el = list.current!;
    const seen = new ResizeObserver(() => setRoomFor(el.clientWidth - 36));
    seen.observe(el);
    return () => seen.disconnect();
  }, []);
  return (
    <div className="glass board-frame rise" style={step(3)}>
      <ul ref={list} className="board linen flex flex-col gap-9 px-[18px] pt-8 pb-10">
        {items
          .slice()
          .sort((a, b) => a.y - b.y || a.x - b.x)
          .map((i, n) => {
            const scale = Math.min(1, room / i.w);
            return (
              <li key={i.id} className={n % 2 ? 'self-end' : 'self-start'} style={{ width: i.w * scale, height: i.h * scale }}>
                <button type="button" aria-label={`Edit ${VISION_KIND[i.kind].label.toLowerCase()} ${i.title}`} onClick={() => onOpen(i)} className="block text-left" style={{ width: i.w, height: i.h, transform: `scale(${scale}) rotate(${Math.max(-2, Math.min(2, i.tilt))}deg)`, transformOrigin: '0 0' }}>
                  <Face item={i} />
                </button>
              </li>
            );
          })}
      </ul>
    </div>
  );
}
