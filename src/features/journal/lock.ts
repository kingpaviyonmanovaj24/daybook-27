/**
 * An optional lock on the journal. It keeps other people who use this device out of the pages inside
 * the app. It is not encryption, and the app says so wherever the lock is offered.
 */
import { create } from 'zustand';
import { saveSettings, settings, useSettings } from '../../data/store';

const useGate = create<{ open: boolean }>()(() => ({ open: false }));
const ROUNDS = 310_000;
const encode = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const decode = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

async function derive(pass: string, salt: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass.normalize('NFKC')), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: decode(salt), iterations: ROUNDS }, key, 256);
  return encode(new Uint8Array(bits));
}

/** Browsers offer the needed functions only on localhost and https addresses. */
export const canLock = () => typeof crypto !== 'undefined' && !!crypto.subtle;

export async function setLock(pass: string) {
  const salt = encode(crypto.getRandomValues(new Uint8Array(16)));
  saveSettings({ journalLock: { salt, hash: await derive(pass, salt) } });
  useGate.setState({ open: true });
}
export async function tryUnlock(pass: string): Promise<boolean> {
  const lock = settings().journalLock;
  if (!lock) return true;
  const same = (await derive(pass, lock.salt)) === lock.hash;
  if (same) {
    if (lock.forgotten) saveSettings({ journalLock: { salt: lock.salt, hash: lock.hash } });
    useGate.setState({ open: true });
  }
  return same;
}

/* A forgotten passphrase must not cost anyone their diary, so the lock can come off after a day's wait.
   Whoever knows the passphrase sees the request on the lock screen and ends it by opening the journal. */
const WAIT = 24 * 3600_000;
export function askToRemove() {
  const lock = settings().journalLock;
  if (lock) saveSettings({ journalLock: { ...lock, forgotten: new Date().toISOString() } });
}
export function keepLock() {
  const lock = settings().journalLock;
  if (lock) saveSettings({ journalLock: { salt: lock.salt, hash: lock.hash } });
}
/** When the lock may come off, if that was asked for. */
export const comesOff = (lock: { forgotten?: string | null } | null): Date | null => (lock?.forgotten ? new Date(Date.parse(lock.forgotten) + WAIT) : null);
export const removeLock = () => void saveSettings({ journalLock: null });
export const closeGate = () => useGate.setState({ open: false });
export const isLocked = () => !!settings().journalLock && !useGate.getState().open;

export function useLocked(): boolean {
  const { journalLock } = useSettings();
  const open = useGate((s) => s.open);
  return !!journalLock && !open;
}
/** True when pages may be listed but their words should stay covered. */
export function useCovered(): boolean {
  const locked = useLocked();
  const { hidePreviews } = useSettings();
  return locked || hidePreviews;
}
