/** With several tabs open, only one of them rings reminders and closes timers. */
let leading = false;
export const isLeader = () => leading;
export function runForLeader() {
  if (!navigator.locks) {
    leading = true;
    return;
  }
  void navigator.locks.request('daybook-keeper', () => {
    leading = true;
    return new Promise<never>(() => {});
  });
}
