/** Sound and browser notifications. */
import { settings } from '../data/store';

let audio: AudioContext | null = null;
/** Browsers only allow sound after a tap or key press, so this is called from one. */
export function primeAudio() {
  try {
    audio ??= new AudioContext();
    if (audio.state === 'suspended') void audio.resume();
  } catch {
    /* no sound on this device */
  }
}
/** A soft bell: a few sine partials that ring and fade. */
export function chime(kind: 'done' | 'nudge' = 'done') {
  if (!settings().sounds) return;
  primeAudio();
  if (!audio) return;
  const notes = kind === 'done' ? [523.25, 659.25, 783.99] : [659.25];
  notes.forEach((hz, i) => {
    const at = audio!.currentTime + 0.02 + i * 0.24;
    [1, 2.01, 3.02].forEach((m, k) => {
      const osc = audio!.createOscillator();
      const gain = audio!.createGain();
      osc.frequency.value = hz * m;
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(0.13 / (k * 2.4 + 1), at + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 1.9 / (k * 0.7 + 1));
      osc.connect(gain).connect(audio!.destination);
      osc.start(at);
      osc.stop(at + 2);
    });
  });
}

export const canNotify = () => 'Notification' in globalThis;
export const notifyState = (): NotificationPermission | 'unsupported' => (canNotify() ? Notification.permission : 'unsupported');

export async function notify(title: string, body: string, tag: string) {
  if (!settings().browserNotifications || notifyState() !== 'granted') return;
  const options: NotificationOptions = { body, tag, icon: './icon-192.png' };
  try {
    // phones only accept notifications from the service worker
    const worker = await navigator.serviceWorker?.getRegistration();
    if (worker) await worker.showNotification(title, options);
    else {
      const n = new Notification(title, options);
      n.onclick = () => {
        window.focus();
        n.close();
      };
    }
  } catch {
    /* the in-app notice is still there */
  }
}
