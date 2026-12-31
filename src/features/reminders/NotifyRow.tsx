import { useEffect, useState } from 'react';
import { ONLY_OPEN } from './nudges';
import { saveSettings, useSettings } from '../../data/store';
import { canNotify, notifyState } from '../../lib/alerts';
import { cn } from '../../ui/cn';
import { Switch } from '../../ui/forms';

/** Turns the browser's own notifications on or off, and says plainly what they can and cannot do. */
export function NotifyRow({ className }: { className?: string }) {
  const { browserNotifications } = useSettings();
  const [state, setState] = useState(notifyState);
  // permission can be changed in the browser itself while this is on screen
  useEffect(() => {
    const look = () => setState(notifyState());
    addEventListener('focus', look);
    return () => removeEventListener('focus', look);
  }, []);
  const on = browserNotifications && state === 'granted';
  const change = async (want: boolean) => {
    if (!want) return void saveSettings({ browserNotifications: false });
    const answer = notifyState() === 'granted' ? 'granted' : await Notification.requestPermission();
    setState(answer);
    saveSettings({ browserNotifications: answer === 'granted' });
  };
  return (
    <div className={cn('flex items-start justify-between gap-4', className)}>
      <span className="leading-snug">
        Browser notifications
        <span className="t-note mt-0.5 block">{state === 'unsupported' ? 'This browser cannot show them.' : state === 'denied' ? 'Blocked by the browser. Allow them for this address in its site settings.' : ONLY_OPEN}</span>
      </span>
      <Switch checked={on} disabled={!canNotify() || state === 'denied'} onChange={(v) => void change(v)} label="Browser notifications" />
    </div>
  );
}
