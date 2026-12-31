/** Where syncing stands, for the parts of the app that show it or wait for it. The work itself is loaded only when an account is connected. */
import { create } from 'zustand';

export type SyncStatus = 'off' | 'syncing' | 'synced' | 'offline' | 'failed';
export interface SyncState {
  /** `off` until someone has signed in on this device. */
  status: SyncStatus;
  email: string | null;
  /** Changes on this device that the account does not have yet. */
  waiting: number;
  at: number | null;
  error: string | null;
  /** The account's news has been fetched, or could not be reached, since the diary was opened. */
  heard: boolean;
}
export const useSync = create<SyncState>()(() => ({ status: 'off', email: null, waiting: 0, at: null, error: null, heard: true }));
export const caughtUp = () => useSync.getState().heard;
