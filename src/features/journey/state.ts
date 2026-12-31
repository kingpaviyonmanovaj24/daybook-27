import { create } from 'zustand';
import { showMode, type Mode } from '../../scene/look';

export const useJourneySheet = create<{ open: boolean }>()(() => ({ open: false }));
export function openJourney(mode: Mode) {
  void showMode(mode);
  useJourneySheet.setState({ open: true });
}
