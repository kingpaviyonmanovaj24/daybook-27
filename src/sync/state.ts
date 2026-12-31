/** Where syncing stands, for the parts of the app that show it or wait for it. The work itself is loaded only when an account is connected. */
import { create } from 'zustand';

export type SyncStatus = 'off' | 'syncing' | 'saving' | 'synced' | 'offline' | 'failed';
export interface SyncState {
  /** `off` until someone has signed in on this device. */
  status: SyncStatus;
  email: string | null;
  name: string | null;
  /** Changes on this device that the account does not have yet. */
  waiting: number;
  /** When this device and the account last agreed. */
  at: number | null;
  error: string | null;
  /** Only signing in again will help. */
  signedOut: boolean;
  /** The account's news has been fetched, or could not be reached, since the diary was opened. */
  heard: boolean;
  /** What Daybook keeps in Google Drive, as Google lists it. */
  cloud: { bytes: number; files: number; photos: number; photoBytes: number } | null;
  /** When everything on this device had been read back from Drive and found whole. */
  verified: { at: string; records: number } | null;
}
export const NO_ACCOUNT: SyncState = { status: 'off', email: null, name: null, waiting: 0, at: null, error: null, signedOut: false, heard: true, cloud: null, verified: null };
export const useSync = create<SyncState>()(() => NO_ACCOUNT);
export const caughtUp = () => useSync.getState().heard;
