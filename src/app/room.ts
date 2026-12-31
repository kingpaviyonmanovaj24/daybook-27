import { create } from 'zustand';

/** How much of the frame around a page is shown. `alone`: the phone's bars make room for the page's own tools. `quiet`: everything but the page steps back. */
export const useRoom = create<{ alone: boolean; quiet: boolean }>()(() => ({ alone: false, quiet: false }));
export const setRoom = (r: Partial<{ alone: boolean; quiet: boolean }>) => useRoom.setState(r);
