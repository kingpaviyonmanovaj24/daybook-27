/** Places that browsers still list under an older spelling. */
const NOW_CALLED: Record<string, string> = {
  'Africa/Asmera': 'Africa/Asmara',
  'America/Buenos_Aires': 'America/Argentina/Buenos_Aires',
  'America/Catamarca': 'America/Argentina/Catamarca',
  'America/Coral_Harbour': 'America/Atikokan',
  'America/Cordoba': 'America/Argentina/Cordoba',
  'America/Godthab': 'America/Nuuk',
  'America/Indianapolis': 'America/Indiana/Indianapolis',
  'America/Jujuy': 'America/Argentina/Jujuy',
  'America/Louisville': 'America/Kentucky/Louisville',
  'America/Mendoza': 'America/Argentina/Mendoza',
  'Asia/Calcutta': 'Asia/Kolkata',
  'Asia/Katmandu': 'Asia/Kathmandu',
  'Asia/Rangoon': 'Asia/Yangon',
  'Asia/Saigon': 'Asia/Ho_Chi_Minh',
  'Atlantic/Faeroe': 'Atlantic/Faroe',
  'Europe/Kiev': 'Europe/Kyiv',
  'Pacific/Enderbury': 'Pacific/Kanton',
  'Pacific/Ponape': 'Pacific/Pohnpei',
  'Pacific/Truk': 'Pacific/Chuuk',
};
const plain = (zone: string) => zone.trim().replace(/[\s_]+/g, ' ').toLowerCase();

export const deviceZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
export const zoneLabel = (zone: string) => (NOW_CALLED[zone] ?? zone).replace(/_/g, ' ');

/** Every zone this browser knows, under the name people use today. */
export function allZones(): string[] {
  const known = typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('timeZone') : [deviceZone()];
  return [...new Set(known.map((z) => NOW_CALLED[z] ?? z))].sort();
}

/** The zone someone means, under its current or its older name, or by its city alone. */
export function findZone(text: string, zones: readonly string[]): string | undefined {
  const want = plain(text);
  if (!want) return undefined;
  const older = Object.entries(NOW_CALLED).find(([old]) => plain(old) === want)?.[1];
  if (older) return older;
  const exact = zones.find((z) => plain(z) === want);
  if (exact) return exact;
  const cities = zones.filter((z) => plain(z.split('/').at(-1)!) === want);
  return cities.length === 1 ? cities[0] : undefined;
}

/** Whether what is typed so far can still become a place in the list. */
export const mayBecomeZone = (text: string, zones: readonly string[]) => [...zones, ...Object.keys(NOW_CALLED)].some((z) => plain(z).includes(plain(text)));

/** India Standard Time, for Asia/Kolkata. */
export function zoneTitle(zone: string, at = new Date()): string {
  try {
    const name = new Intl.DateTimeFormat('en-GB', { timeZone: zone, timeZoneName: 'long' }).formatToParts(at).find((p) => p.type === 'timeZoneName')?.value;
    return name && !/^GMT[+-]/.test(name) ? `${name} (${zoneLabel(zone)})` : zoneLabel(zone);
  } catch {
    return zoneLabel(zone);
  }
}
