import {
  AlarmClock, Apple, Bed, Bike, BookOpen, Brain, Brush, Code2, Coffee, Droplet, Dumbbell, Footprints, GraduationCap, HeartHandshake, Languages, Leaf, Lightbulb, Music, NotebookPen, PersonStanding, PhoneOff, Pill, Smile, Sprout, Sunrise, Wallet,
  type LucideIcon,
} from 'lucide-react';

export const HABIT_ICONS: Record<string, LucideIcon> = {
  Sprout, Sunrise, AlarmClock, Code2, BookOpen, NotebookPen, GraduationCap, Lightbulb, Brain, Droplet, Dumbbell, Footprints, Bike, PersonStanding, Bed, Apple, Pill, Leaf, Coffee, PhoneOff, Music, Brush, Languages, Wallet, HeartHandshake, Smile,
};
export function HabitIcon({ name, size = 18, className }: { name: string; size?: number; className?: string }) {
  const Icon = HABIT_ICONS[name] ?? Sprout;
  return <Icon size={size} strokeWidth={1.7} className={className} aria-hidden />;
}
