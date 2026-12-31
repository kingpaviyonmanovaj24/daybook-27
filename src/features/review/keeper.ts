/** Writes the reports of days and months that are over: when the diary opens, and when midnight passes while it is open. */
import { clock, onTick } from '../../lib/clock';
import { isLeader } from '../../lib/leader';
import { monthName, monthStart } from '../../lib/dates';
import { settings } from '../../data/store';
import { caughtUp } from '../../sync/state';
import { readDiary } from '../../logic/diary';
import { writeMonthReviews } from '../../logic/month';
import { writeReports } from '../../logic/report';
import { toast } from '../../ui/toast';

let done = '';
function look() {
  const { real } = clock();
  // another device may already have written them, so its news comes first
  if (done === real || !isLeader() || !settings().onboarded || !caughtUp()) return;
  done = real;
  writeReports(readDiary());
  const newest = writeMonthReviews(readDiary()).at(-1);
  if (newest) toast(`Your ${monthName(newest)} is ready to look back on`, { kind: 'milestone', slot: 'month', life: 12_000, action: { label: 'Open it', run: () => void (location.hash = `#/review/monthly?date=${monthStart(newest)}`) } });
}
export const startKeeper = () => onTick(look);
