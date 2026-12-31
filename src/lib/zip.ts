/** Reads and writes ordinary zip files, so a backup can be opened by anything and not only by this app. */

const CRC = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
export function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC[(c ^ bytes[i]!) & 255]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

type Field = [size: 2 | 4, value: number];
function pack(fields: Field[]): Uint8Array<ArrayBuffer> {
  const view = new DataView(new ArrayBuffer(fields.reduce((n, [size]) => n + size, 0)));
  let at = 0;
  for (const [size, value] of fields) {
    if (size === 2) view.setUint16(at, value, true);
    else view.setUint32(at, value, true);
    at += size;
  }
  return new Uint8Array(view.buffer);
}

export interface Entry {
  name: string;
  /** Text is compressed. Photos already are, so they go in as they came. */
  data: string | Blob;
}

export async function zip(entries: Entry[], when = new Date()): Promise<Blob> {
  const body: BlobPart[] = [];
  const directory: BlobPart[] = [];
  const time = (when.getHours() << 11) | (when.getMinutes() << 5) | (when.getSeconds() >> 1);
  const date = ((when.getFullYear() - 1980) << 9) | ((when.getMonth() + 1) << 5) | when.getDate();
  let at = 0;
  let listed = 0;
  for (const e of entries) {
    const name = new TextEncoder().encode(e.name);
    const plain = typeof e.data === 'string' ? new Blob([e.data]) : e.data;
    const sum = crc32(new Uint8Array(await plain.arrayBuffer()));
    const squeeze = typeof e.data === 'string' && 'CompressionStream' in globalThis;
    const stored = squeeze ? await new Response(plain.stream().pipeThrough(new CompressionStream('deflate-raw'))).blob() : plain;
    const shared: Field[] = [[2, 20], [2, 0x0800], [2, squeeze ? 8 : 0], [2, time], [2, date], [4, sum], [4, stored.size], [4, plain.size], [2, name.length], [2, 0]];
    body.push(pack([[4, 0x04034b50], ...shared]), name, stored);
    directory.push(pack([[4, 0x02014b50], [2, 20], ...shared, [2, 0], [2, 0], [2, 0], [4, 0], [4, at]]), name);
    at += 30 + name.length + stored.size;
    listed += 46 + name.length;
  }
  const end = pack([[4, 0x06054b50], [2, 0], [2, 0], [2, entries.length], [2, entries.length], [4, listed], [4, at], [2, 0]]);
  return new Blob([...body, ...directory, end], { type: 'application/zip' });
}

const damaged = () => new Error('The zip file is damaged.');

async function inflate(raw: Blob, size: number): Promise<Uint8Array<ArrayBuffer>> {
  const reader = raw.stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  const out = new Uint8Array(size);
  let at = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    // never unpack more than the file said it holds
    if (at + value.length > size) throw damaged();
    out.set(value, at);
    at += value.length;
  }
  if (at !== size) throw damaged();
  return out;
}

const LARGEST = 400_000_000;
/** Lists what a zip holds. Each file is only read, and checked against its sum, when asked for. */
export async function unzip(file: Blob): Promise<Map<string, () => Promise<Uint8Array<ArrayBuffer>>>> {
  const tail = new DataView(await file.slice(Math.max(0, file.size - 65_557)).arrayBuffer());
  let end = tail.byteLength - 22;
  while (end >= 0 && tail.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error('This is not a zip file.');
  const count = tail.getUint16(end + 10, true);
  const start = tail.getUint32(end + 16, true);
  const list = new DataView(await file.slice(start, start + tail.getUint32(end + 12, true)).arrayBuffer());
  const files = new Map<string, () => Promise<Uint8Array<ArrayBuffer>>>();
  let at = 0;
  for (let i = 0; i < count; i++) {
    if (at + 46 > list.byteLength || list.getUint32(at, true) !== 0x02014b50) throw damaged();
    const method = list.getUint16(at + 10, true);
    const sum = list.getUint32(at + 16, true);
    const packed = list.getUint32(at + 20, true);
    const size = list.getUint32(at + 24, true);
    const nameLength = list.getUint16(at + 28, true);
    const local = list.getUint32(at + 42, true);
    if (at + 46 + nameLength > list.byteLength) throw damaged();
    const name = new TextDecoder().decode(new Uint8Array(list.buffer, at + 46, nameLength));
    at += 46 + nameLength + list.getUint16(at + 30, true) + list.getUint16(at + 32, true);
    if (name.endsWith('/')) continue;
    files.set(name, async () => {
      if ((method !== 0 && method !== 8) || size > LARGEST) throw damaged();
      const head = new DataView(await file.slice(local, local + 30).arrayBuffer());
      if (head.byteLength < 30 || head.getUint32(0, true) !== 0x04034b50) throw damaged();
      const from = local + 30 + head.getUint16(26, true) + head.getUint16(28, true);
      const raw = file.slice(from, from + packed);
      const bytes = method === 8 ? await inflate(raw, size) : new Uint8Array(await raw.arrayBuffer());
      if (bytes.length !== size || crc32(bytes) !== sum) throw damaged();
      return bytes;
    });
  }
  return files;
}
