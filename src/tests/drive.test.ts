import { createHash } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Drive, OtherPerson, Stuck } from '../sync/drive';
import { forgetToken, SignedOut } from '../sync/session';

/** Answers like Google, for the few cases that a healthy Drive never shows. */
let calls: { url: string; method: string; token: string | undefined }[] = [];
let answers: ((url: string, init: RequestInit) => Response | null)[] = [];
let tokens = 0;
const json = (body: unknown, status = 200, headers = {}) => new Response(JSON.stringify(body), { status, headers });
const problem = (status: number, reason: string) => json({ error: { errors: [{ reason }] } }, status);
const sum = (s: string) => createHash('sha256').update(s).digest('hex');
beforeEach(() => {
  calls = [];
  answers = [];
  tokens = 0;
  forgetToken();
  vi.stubGlobal('navigator', { onLine: true });
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    if (url.startsWith('/api/auth')) return json({ token: `t${++tokens}`, seconds: 3600, account: { id: 'me', email: '', name: '' } });
    calls.push({ url, method: init.method ?? 'GET', token: (init.headers as Record<string, string>).authorization });
    if (url.includes('generateIds')) return json({ ids: ['new'] });
    const answer = answers.shift()?.(url, init);
    return answer ?? json({});
  });
  vi.spyOn(Math, 'random').mockReturnValue(0);
  vi.useFakeTimers({ shouldAdvanceTime: true, advanceTimeDelta: 500 });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
const body = new Blob(['hello'], { type: 'application/json' });
const ok = (id = 'new', s = sum('hello')) => () => json({ id, name: 'n', size: '5', sha256Checksum: s, modifiedTime: 'x' });

describe('talking to Google Drive', () => {
  it('asks only for its own folder, page by page', async () => {
    answers = [() => json({ files: [{ id: 'a', name: 'a' }], nextPageToken: 'more' }), () => json({ files: [{ id: 'b', name: 'b' }] })];
    expect((await new Drive('me').list()).map((f) => f.id)).toEqual(['a', 'b']);
    expect(calls.every((c) => c.url.startsWith('https://www.googleapis.com/') && c.url.includes('spaces=appDataFolder'))).toBe(true);
  });
  it('gets a new token once when the old one ran out, and gives up when that does not help', async () => {
    answers = [() => problem(401, 'authError'), () => json({ files: [] })];
    await new Drive('me').list();
    expect(calls.map((c) => c.token)).toEqual(['Bearer t1', 'Bearer t2']);
    answers = [() => problem(401, 'authError'), () => problem(401, 'authError')];
    await expect(new Drive('me').list()).rejects.toThrow(SignedOut);
  });
  it('never uses another account\u2019s token', async () => {
    await expect(new Drive('somebody else').list()).rejects.toThrow(OtherPerson);
    expect(calls).toEqual([]);
  });
  it('waits and tries again when Google is busy, but not when the storage is full', async () => {
    answers = [() => problem(403, 'userRateLimitExceeded'), () => problem(503, ''), () => json({ files: [] })];
    await new Drive('me').list();
    expect(calls).toHaveLength(3);
    answers = [() => problem(403, 'storageQuotaExceeded')];
    await expect(new Drive('me').save('n', body, null)).rejects.toThrow(Stuck);
  });
  it('does not make a second file when the first try had arrived after all', async () => {
    answers = [() => problem(409, 'conflict'), ok()];
    expect((await new Drive('me').save('n', body, null)).id).toBe('new');
    expect(calls.map((c) => c.method)).toEqual(['GET', 'POST', 'PATCH']);
  });
  it('sends a file again when it did not arrive whole', async () => {
    answers = [ok('f', 'damaged'), ok('f')];
    expect((await new Drive('me').save('n', body, 'f')).sum).toBe(sum('hello'));
    answers = [ok('f', 'damaged'), ok('f', 'damaged')];
    await expect(new Drive('me').save('n', body, 'f')).rejects.toThrow(/whole/);
  });
  it('makes a file anew when it was removed meanwhile', async () => {
    answers = [() => problem(404, 'notFound'), ok()];
    expect((await new Drive('me').save('n', body, 'gone')).id).toBe('new');
  });
});
