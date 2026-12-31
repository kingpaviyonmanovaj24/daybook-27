import { ImagePlus } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { fileUrl, saveFile, useData } from '../data/store';
import { useSync } from '../sync/state';
import { cn } from './cn';
import { Skeleton } from './display';
import { toast } from './toast';

const LONGEST = 1800;

/** Scales a photo down to something a page needs and re-encodes it, so the diary stays quick and small. */
async function prepare(file: File): Promise<{ blob: Blob; width: number; height: number }> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const scale = Math.min(1, LONGEST / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  // small animated or already compact pictures are kept as they are
  if (scale === 1 && file.size < 400_000) {
    bitmap.close();
    return { blob: file, width, height };
  }
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/webp', 0.86));
  return { blob: blob && blob.size < file.size ? blob : file, width, height };
}

/** Saves a photo and returns its id, or null with an explanation on screen. */
export async function keepPhoto(file: File | undefined | null): Promise<{ id: string; width: number; height: number } | null> {
  if (!file) return null;
  if (!file.type.startsWith('image/')) {
    toast('That file is not a picture.', { kind: 'problem', detail: 'Use a JPG, PNG, WebP, AVIF or GIF.' });
    return null;
  }
  try {
    const { blob, width, height } = await prepare(file);
    const id = await saveFile(blob, file.name, { width, height });
    return { id, width, height };
  } catch (e) {
    const full = e instanceof DOMException && e.name === 'QuotaExceededError';
    toast(full ? 'There is no room left for this photo.' : 'This photo could not be opened.', { kind: 'problem', detail: full ? 'Free some disk space or export a backup first.' : 'Try saving it as a JPG or PNG.' });
    return null;
  }
}

export function useMediaUrl(id: string | null | undefined): string | null | undefined {
  const [url, setUrl] = useState<string | null | undefined>(undefined);
  // a photo from another device may be on its way: look again when its record arrives, or when Google Drive is back
  const here = useData((s) => !!id && !!s.journal_media[id]);
  const again = useSync((s) => url === null && s.status === 'synced');
  useEffect(() => {
    let live = true;
    setUrl((u) => (u === null ? null : undefined));
    if (id) void fileUrl(id).then((u) => live && setUrl(u));
    return () => {
      live = false;
    };
  }, [id, here, again]);
  return url;
}

export function Photo({ id, alt, className }: { id: string; alt: string; className?: string }) {
  const url = useMediaUrl(id);
  if (url === undefined) return <Skeleton className={cn('rounded-none', className)} />;
  if (url === null) return <div className={cn('grid place-items-center bg-well t-note', className)}>Photo not found</div>;
  return <img src={url} alt={alt} className={className} decoding="async" draggable={false} />;
}

export function PhotoButton({ onPhoto, children, className, multiple }: { onPhoto: (photo: { id: string; width: number; height: number }) => void; children?: ReactNode; className?: string; multiple?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  return (
    <>
      <input
        ref={input}
        type="file"
        accept="image/*"
        multiple={multiple}
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={async (e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = '';
          setBusy(true);
          for (const f of files) {
            const photo = await keepPhoto(f);
            if (photo) onPhoto(photo);
          }
          setBusy(false);
        }}
      />
      <button type="button" disabled={busy} onClick={() => input.current?.click()} className={className ?? 'inline-flex h-10 items-center gap-2 rounded-control bg-well px-4 text-[0.9rem] transition hover:bg-well-2 disabled:opacity-50'}>
        {children ?? (
          <>
            <ImagePlus size={17} strokeWidth={1.75} aria-hidden /> {busy ? 'Adding' : 'Add a photo'}
          </>
        )}
      </button>
    </>
  );
}
