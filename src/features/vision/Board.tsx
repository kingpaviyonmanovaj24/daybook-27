import { ArrowDownToLine, Link2, Pencil, Trash2 } from 'lucide-react';
import { memo, useCallback, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { useNavigate } from 'react-router';
import { Face } from './Face';
import { useRow } from '../../data/store';
import { VISION_AREA, VISION_KIND } from '../../data/constants';
import type { VisionItem } from '../../data/types';
import { BOARD, halfHeight, moved, resized, turned, type Place } from '../../logic/board';
import { IconButton } from '../../ui/button';
import { cn, scroller } from '../../ui/cn';

type Mode = 'move' | 'size' | 'turn';
type Grab = (e: PointerEvent, item: VisionItem, mode: Mode) => void;

export interface BoardProps {
  items: VisionItem[];
  area: VisionItem['area'] | null;
  selected: string | null;
  onSelect: (id: string | null) => void;
  onEdit: (item: VisionItem) => void;
  onDelete: (item: VisionItem) => void;
  onPlace: (item: VisionItem, to: Partial<VisionItem>) => void;
  onBack: (item: VisionItem) => void;
  onPhotos: (files: File[], at: { x: number; y: number }) => void;
  /** The smallest the board may be drawn. Below that it scrolls sideways instead. */
  smallest?: number;
}

export function Board({ items, area, selected, onSelect, onEdit, onDelete, onPlace, onBack, onPhotos, smallest = 0 }: BoardProps) {
  const go = useNavigate();
  const frame = useRef<HTMLDivElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [live, setLive] = useState<{ id: string; place: Place; mode: Mode } | null>(null);
  const [over, setOver] = useState(false);
  useLayoutEffect(() => {
    const el = frame.current!;
    const fit = () => setScale(Math.max(smallest, el.clientWidth / BOARD));
    fit();
    const seen = new ResizeObserver(fit);
    seen.observe(el);
    return () => seen.disconnect();
  }, [smallest]);

  // handlers stay the same function between renders, so only the card in hand is drawn again
  const now = useRef({ scale, selected, onSelect, onEdit, onPlace, onDelete });
  now.current = { scale, selected, onSelect, onEdit, onPlace, onDelete };

  const grab = useCallback<Grab>((e, item, mode) => {
    if (e.button !== 0) return;
    // on a touch screen the first tap chooses a card; only a chosen card moves, so the page can still be scrolled
    if (mode === 'move' && e.pointerType !== 'mouse' && now.current.selected !== item.id) return;
    e.stopPropagation();
    now.current.onSelect(item.id);
    const el = e.currentTarget as HTMLElement;
    el.setPointerCapture(e.pointerId);
    const at = (x: number, y: number) => {
      const r = layer.current!.getBoundingClientRect();
      return { x: (x - r.left) / now.current.scale, y: (y - r.top) / now.current.scale };
    };
    const from = at(e.clientX, e.clientY);
    let last = { x: e.clientX, y: e.clientY, shift: e.shiftKey };
    let place: Place | null = null;
    let tick = 0;
    const draw = () => {
      tick = requestAnimationFrame(draw);
      const edge = mode === 'turn' ? 0 : last.y > innerHeight - 48 ? 9 : last.y < 48 ? -9 : 0;
      if (edge && place) scroller().scrollTop += edge;
      const p = at(last.x, last.y);
      const dx = p.x - from.x;
      const dy = p.y - from.y;
      if (!place && Math.hypot(dx, dy) < 3) return;
      const next = mode === 'move' ? moved(item, dx, dy) : mode === 'size' ? resized(item, dx, dy, last.shift) : turned(item, (Math.atan2(p.y - item.y - item.h / 2, p.x - item.x - item.w / 2) * 180) / Math.PI + 90);
      if (place && next.x === place.x && next.y === place.y && next.w === place.w && next.h === place.h && next.tilt === place.tilt) return;
      place = next;
      setLive({ id: item.id, place, mode });
    };
    const move = (ev: globalThis.PointerEvent) => void (last = { x: ev.clientX, y: ev.clientY, shift: ev.shiftKey });
    const stop = (ev: globalThis.PointerEvent) => {
      cancelAnimationFrame(tick);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', stop);
      el.removeEventListener('pointercancel', stop);
      setLive(null);
      if (place && ev.type === 'pointerup') now.current.onPlace(item, { x: place.x, y: place.y, w: place.w, h: place.h, tilt: place.tilt });
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', stop);
    el.addEventListener('pointercancel', stop);
    tick = requestAnimationFrame(draw);
  }, []);

  const keys = useCallback((e: KeyboardEvent, item: VisionItem) => {
    const { onPlace: place, onEdit: open, onDelete: drop, onSelect: choose } = now.current;
    const by = e.shiftKey ? 48 : 8;
    const way = { ArrowLeft: [-by, 0], ArrowRight: [by, 0], ArrowUp: [0, -by], ArrowDown: [0, by] }[e.key];
    if (way) place(item, moved(item, way[0]!, way[1]!));
    else if (e.key === '+' || e.key === '=') place(item, resized(item, item.w * 0.06, item.h * 0.06, true));
    else if (e.key === '-') place(item, resized(item, item.w * -0.06, item.h * -0.06, true));
    else if (e.key === '[') place(item, turned(item, item.tilt - 2));
    else if (e.key === ']') place(item, turned(item, item.tilt + 2));
    else if (e.key === 'Enter' || e.key === ' ') open(item);
    else if (e.key === 'Delete' || e.key === 'Backspace') drop(item);
    else if (e.key === 'Escape') choose(null);
    else return;
    e.preventDefault();
    e.stopPropagation();
  }, []);

  const chosen = items.find((i) => i.id === selected);
  const shown = chosen && live?.id === chosen.id ? { ...chosen, ...live.place } : chosen;
  const bottom = Math.max(700, ...items.map((i) => i.y + i.h + 84), live ? live.place.y + live.place.h + 84 : 0);
  let bar = { left: 0, top: 0 };
  if (shown) {
    const middle = (shown.y + shown.h / 2) * scale;
    const half = halfHeight(shown) * scale;
    const above = middle - half - 88;
    bar = { left: Math.min(BOARD * scale - 116, Math.max(116, (shown.x + shown.w / 2) * scale)), top: above > 4 ? above : middle + half + 20 };
  }

  return (
    <div
      ref={frame}
      className={cn('board linen', smallest && 'thin-bar overflow-x-auto')}
      onPointerDown={() => onSelect(null)}
      onDragOver={(e) => {
        if (![...e.dataTransfer.types].includes('Files')) return;
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        const r = layer.current!.getBoundingClientRect();
        onPhotos([...e.dataTransfer.files].filter((f) => f.type.startsWith('image/')), { x: (e.clientX - r.left) / scale, y: (e.clientY - r.top) / scale });
      }}
    >
      <div style={{ height: bottom * scale, width: smallest ? BOARD * scale : undefined }}>
        <div ref={layer} role="group" aria-label="Vision board" style={{ width: BOARD, height: bottom, transform: `scale(${scale})`, transformOrigin: '0 0' }}>
          {items.map((i) => (
            <Piece key={i.id} item={i} place={live?.id === i.id ? live.place : i} on={selected === i.id} held={live?.id === i.id} faded={!!area && i.area !== area} scale={scale} grab={grab} keys={keys} choose={now} />
          ))}
        </div>
      </div>
      {over && <div className="pointer-events-none absolute inset-3 z-[9999] grid place-items-center rounded-[10px] border-2 border-dashed border-accent bg-accent/10 font-serif text-[1.3rem]">Let go to pin it here</div>}
      {shown && !live && (
        <div className="glass-solid absolute z-[9999] flex -translate-x-1/2 items-center gap-0.5 rounded-[14px] p-1" style={bar} onPointerDown={(e) => e.stopPropagation()} role="toolbar" aria-label="This card">
          <IconButton size="sm" icon={Pencil} label="Edit" onClick={() => onEdit(shown)} />
          {shown.goalId && <IconButton size="sm" icon={Link2} label="Open the goal" onClick={() => go(`/goals/${shown.goalId}`)} />}
          <IconButton size="sm" icon={ArrowDownToLine} label="Move behind the others" onClick={() => onBack(shown)} />
          <IconButton size="sm" icon={Trash2} label="Take down" onClick={() => onDelete(shown)} />
        </div>
      )}
      <p className="sr-only" aria-live="polite">
        {shown && `${VISION_KIND[shown.kind].label} at ${Math.round(shown.x)}, ${Math.round(shown.y)}`}
      </p>
    </div>
  );
}

interface PieceProps {
  item: VisionItem;
  place: Place;
  on: boolean;
  held: boolean;
  faded: boolean;
  scale: number;
  grab: Grab;
  keys: (e: KeyboardEvent, item: VisionItem) => void;
  choose: { current: { onSelect: (id: string | null) => void; onEdit: (item: VisionItem) => void } };
}
const Piece = memo(function Piece({ item, place, on, held, faded, scale, grab, keys, choose }: PieceProps) {
  const goal = useRow('goals', item.goalId);
  const words = item.title || (item.kind === 'goal' && goal?.title) || item.text.slice(0, 80);
  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={`${VISION_KIND[item.kind].label}${words ? `: ${words}` : ''}. ${VISION_AREA[item.area].label}. Enter to edit, arrow keys to move.`}
      className="piece"
      data-on={on || undefined}
      data-held={held || undefined}
      data-faded={faded || undefined}
      // a chosen card must not hand its touches to the page's own scrolling
      style={{ touchAction: on ? 'none' : 'auto', width: place.w, height: place.h, transform: `translate(${place.x}px, ${place.y}px) rotate(${place.tilt}deg)`, zIndex: held ? 9000 : item.z }}
      onPointerDown={(e) => grab(e, item, 'move')}
      onClick={(e) => {
        e.stopPropagation();
        choose.current.onSelect(item.id);
      }}
      onDoubleClick={() => choose.current.onEdit(item)}
      onKeyDown={(e) => e.target === e.currentTarget && keys(e, item)}
      onFocus={(e) => e.target.matches(':focus-visible') && choose.current.onSelect(item.id)}
    >
      <Face item={item} />
      {on && (
        <>
          <span data-turn title="Turn" className="board-handle" style={{ left: '50%', top: -34 / scale, transform: `translate(-50%, -50%) scale(${1 / scale})` }} onPointerDown={(e) => grab(e, item, 'turn')} />
          <span data-size title="Resize. Hold Shift to keep its shape." className="board-handle" style={{ right: 0, bottom: 0, transform: `translate(50%, 50%) scale(${1 / scale})` }} onPointerDown={(e) => grab(e, item, 'size')} />
        </>
      )}
    </div>
  );
});
