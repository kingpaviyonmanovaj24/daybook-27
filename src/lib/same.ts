type Loose = Record<string, unknown>;
export const plain = (v: unknown): v is Loose => !!v && typeof v === 'object' && !Array.isArray(v);
/** Equal whatever order the keys are in. */
export function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => same(x, b[i]));
  if (plain(a) && plain(b)) {
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    return [...keys].every((k) => same(a[k] ?? null, b[k] ?? null));
  }
  return (a ?? null) === (b ?? null);
}
