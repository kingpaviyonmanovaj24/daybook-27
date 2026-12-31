import { useCallback, useSyncExternalStore } from 'react';

/** Follows a media query. For layouts that differ in kind, not only in size; everything else stays in CSS. */
export function useMedia(query: string): boolean {
  const listen = useCallback(
    (changed: () => void) => {
      const m = matchMedia(query);
      m.addEventListener('change', changed);
      return () => m.removeEventListener('change', changed);
    },
    [query],
  );
  return useSyncExternalStore(listen, () => matchMedia(query).matches);
}
export const usePhone = () => useMedia('(max-width: 767px)');
