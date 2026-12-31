/**
 * Every Google account has its own diary in this browser, in a database of its own, so that nothing written by one
 * person can ever show up under, or be sent to, another person's account. This only remembers which is which.
 */
interface Shelf {
  current: string;
  /** Database name to account. One without an account is a diary that was never connected. */
  owners: Record<string, string>;
}
let first = 'daybook-2027';
const key = () => `${first}-shelf`;
function read(): Shelf {
  try {
    const s = JSON.parse(localStorage.getItem(key()) ?? 'null') as Shelf | null;
    if (s && typeof s.current === 'string' && s.owners && typeof s.owners === 'object') return s;
  } catch {
    /* unreadable: the first diary is always there */
  }
  return { current: first, owners: {} };
}
const save = (s: Shelf) => localStorage.setItem(key(), JSON.stringify(s));

/** The diary to open. `name` is the one every browser starts with. */
export function currentDiary(name: string): string {
  first = name;
  return read().current;
}
export function own(diary: string, account: string) {
  const s = read();
  save({ ...s, owners: { ...s.owners, [diary]: account } });
}
export const diaryOf = (account: string): string | null => Object.entries(read().owners).find(([, a]) => a === account)?.[0] ?? null;
export function openNext(diary: string) {
  save({ ...read(), current: diary });
}
/** A diary nobody has signed in to. */
export function blankDiary(): string {
  const { owners } = read();
  if (!owners[first]) return first;
  let n = 2;
  while (owners[`${first}-${n}`]) n++;
  return `${first}-${n}`;
}
export function forget(diary: string) {
  const s = read();
  const owners = { ...s.owners };
  delete owners[diary];
  save({ ...s, owners });
}

/** Small things kept beside the diary, such as a running timer. They belong to it, not to whoever comes next. */
const SHARED = new Set(['daybook:look']);
const beside = () => Object.keys(localStorage).filter((k) => k.startsWith('daybook:') && !SHARED.has(k));
export const takeAside = (): Record<string, string> => Object.fromEntries(beside().map((k) => [k, localStorage.getItem(k)!]));
export function layOut(things: Record<string, string>) {
  for (const k of beside()) localStorage.removeItem(k);
  localStorage.removeItem('daybook:look');
  for (const [k, v] of Object.entries(things)) localStorage.setItem(k, v);
}
