/** Talks to the Google Drive API, and only to the hidden folder that belongs to Daybook. Knows nothing about diaries. */
import { accessToken, SignedOut, Unreachable } from './session';

/** In development a test may put a stand-in here. The built app always talks to Google. */
const HOST = (import.meta.env?.DEV && (import.meta.env.VITE_TEST_DRIVE as string | undefined)) || 'https://www.googleapis.com';
const FOLDER = 'appDataFolder';
const FIELDS = 'id,name,size,sha256Checksum,modifiedTime';
/** Google takes up to this much in one simple request. */
const SMALL = 5_000_000;

export interface DriveFile {
  id: string;
  name: string;
  size: number;
  sum: string;
  modified: string;
}
/** Something only the person can put right. Trying again by itself would not help. */
export class Stuck extends Error {}
export class OtherPerson extends Error {}

const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));
const BUSY = new Set(['userRateLimitExceeded', 'rateLimitExceeded', 'backendError', 'internalError']);

export async function sha256(body: Blob | Uint8Array<ArrayBuffer>): Promise<string> {
  const bytes = body instanceof Blob ? await body.arrayBuffer() : body;
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export class Drive {
  private owner: string;
  private ids: string[] = [];
  /** `owner` is the account this diary belongs to. No request is ever made with anybody else's token. */
  constructor(owner: string) {
    this.owner = owner;
  }

  private async ask(path: string, init: RequestInit = {}, missingIsFine = false): Promise<Response> {
    let renewed = false;
    for (let n = 0; ; n++) {
      const token = await accessToken(renewed && n === 1);
      if (token.account.id !== this.owner) throw new OtherPerson('Another Google account is signed in here. Reload the page to see its diary.');
      let reply: Response;
      try {
        reply = await fetch(path.startsWith('http') ? path : HOST + path, { ...init, headers: { ...(init.headers as Record<string, string>), authorization: `Bearer ${token.value}` }, cache: 'no-store', signal: AbortSignal.timeout(90_000) });
      } catch {
        if (n < 2 && navigator.onLine) {
          await pause(1000 * 2 ** n);
          continue;
        }
        throw new Unreachable('Google Drive could not be reached.');
      }
      if (reply.ok || (missingIsFine && reply.status === 404)) return reply;
      const body = (await reply.clone().json().catch(() => null)) as { error?: { errors?: { reason?: string }[]; status?: string; details?: { reason?: string }[] } } | null;
      const reason = body?.error?.errors?.[0]?.reason ?? body?.error?.details?.[0]?.reason ?? '';
      if (reply.status === 401) {
        if (renewed) throw new SignedOut('Google no longer accepts this sign-in. Sign in again to go on saving to your Drive.');
        renewed = true;
        n = 0;
        continue;
      }
      if (reply.status === 403 && reason === 'storageQuotaExceeded') throw new Stuck('Your Google storage is full, so Google Drive takes nothing new. Free some space, or get more, and Daybook carries on by itself.');
      if (reply.status === 403 && /accessNotConfigured|SERVICE_DISABLED/.test(reason)) throw new Stuck('The Google Drive API is not switched on for this copy of Daybook. The steps are in docs/GOOGLE-DRIVE.md.');
      if (reply.status === 403 && /insufficient|ACCESS_TOKEN_SCOPE/i.test(reason)) throw new SignedOut('Daybook may not use its folder in your Drive. Sign in again and allow it.');
      const slow = reply.status === 429 || reply.status >= 500 || reply.status === 408 || (reply.status === 403 && BUSY.has(reason));
      if (!slow) throw Object.assign(new Error(`Google Drive answered ${reply.status}${reason ? ` (${reason})` : ''}.`), { status: reply.status });
      if (n >= 4) throw new Unreachable(reply.status === 429 || reply.status === 403 ? 'Google asks for a short pause. Daybook tries again in a few minutes.' : 'Google Drive is having trouble at the moment.');
      // longer each time, and never at the same moment as another device
      await pause(Math.min(32_000, 1000 * 2 ** n) + Math.random() * 1000);
    }
  }

  /** The files in Daybook's folder, or only those changed after a moment. */
  async list(since?: string): Promise<DriveFile[]> {
    const all: DriveFile[] = [];
    let page = '';
    do {
      const q = new URLSearchParams({ spaces: FOLDER, pageSize: '1000', fields: `nextPageToken,files(${FIELDS})` });
      if (since) q.set('q', `modifiedTime > '${since}'`);
      if (page) q.set('pageToken', page);
      const got = (await (await this.ask(`/drive/v3/files?${q}`)).json()) as { files?: Record<string, string>[]; nextPageToken?: string };
      all.push(...(got.files ?? []).map(asFile));
      page = got.nextPageToken ?? '';
    } while (page);
    return all;
  }
  async read(id: string): Promise<Blob | null> {
    const reply = await this.ask(`/drive/v3/files/${encodeURIComponent(id)}?alt=media`, {}, true);
    return reply.status === 404 ? null : reply.blob();
  }
  async remove(id: string): Promise<void> {
    await this.ask(`/drive/v3/files/${encodeURIComponent(id)}`, { method: 'DELETE' }, true);
  }
  /** Saves a file, and does not return before Google has confirmed that it holds exactly these bytes. */
  async save(name: string, body: Blob, known: string | null): Promise<DriveFile> {
    const sum = await sha256(body);
    let saved = known ? await this.replace(known, body) : null;
    saved ??= await this.create(name, body);
    if (saved.sum && saved.sum !== sum) {
      saved = (await this.replace(saved.id, body)) ?? saved;
      if (saved.sum !== sum) throw new Unreachable('A file did not arrive whole in Google Drive. Daybook will send it again.');
    }
    return { ...saved, sum };
  }
  private async replace(id: string, body: Blob): Promise<DriveFile | null> {
    const at = `/upload/drive/v3/files/${encodeURIComponent(id)}`;
    if (body.size > SMALL) return this.inOneGo(`${at}?uploadType=resumable&fields=${FIELDS}`, 'PATCH', {}, body);
    const reply = await this.ask(`${at}?uploadType=media&fields=${FIELDS}`, { method: 'PATCH', headers: { 'content-type': body.type || 'application/octet-stream' }, body }, true);
    return reply.status === 404 ? null : asFile(await reply.json());
  }
  private async create(name: string, body: Blob): Promise<DriveFile> {
    // the name of the file is agreed beforehand, so that a request sent twice cannot leave two files
    if (!this.ids.length) this.ids = ((await (await this.ask(`/drive/v3/files/generateIds?count=100&space=${FOLDER}`)).json()) as { ids: string[] }).ids;
    const id = this.ids.pop()!;
    const about = { id, name, parents: [FOLDER], mimeType: body.type || 'application/octet-stream' };
    try {
      if (body.size > SMALL) return (await this.inOneGo(`/upload/drive/v3/files?uploadType=resumable&fields=${FIELDS}`, 'POST', about, body))!;
      const edge = `daybook-${crypto.randomUUID()}`;
      const form = new Blob([`--${edge}\r\ncontent-type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(about)}\r\n--${edge}\r\ncontent-type: ${about.mimeType}\r\n\r\n`, body, `\r\n--${edge}--`]);
      return asFile(await (await this.ask(`/upload/drive/v3/files?uploadType=multipart&fields=${FIELDS}`, { method: 'POST', headers: { 'content-type': `multipart/related; boundary=${edge}` }, body: form })).json());
    } catch (e) {
      // the first try had arrived after all
      if ((e as { status?: number }).status === 409) return (await this.replace(id, body))!;
      throw e;
    }
  }
  /** Google asks for larger files in two steps. */
  private async inOneGo(url: string, method: string, about: object, body: Blob): Promise<DriveFile | null> {
    const start = await this.ask(url, { method, headers: { 'content-type': 'application/json; charset=UTF-8', 'x-upload-content-type': body.type || 'application/octet-stream' }, body: JSON.stringify(about) }, true);
    if (start.status === 404) return null;
    const to = start.headers.get('location');
    if (!to || new URL(to).origin !== new URL(HOST).origin) throw new Unreachable('Google Drive did not take the file.');
    return asFile(await (await this.ask(to, { method: 'PUT', body })).json());
  }
}
const asFile = (f: Record<string, string>): DriveFile => ({ id: f.id!, name: f.name!, size: Number(f.size ?? 0), sum: f.sha256Checksum ?? '', modified: f.modifiedTime ?? '' });
