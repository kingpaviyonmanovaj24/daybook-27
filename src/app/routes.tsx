import { lazy, type ComponentType } from 'react';
import { createHashRouter, Navigate, type RouteObject } from 'react-router';
import { Shell } from './Shell';
import Today from '../features/today/Today';

/** Each module is fetched the first time it is opened. */
const page = (load: () => Promise<{ default: ComponentType }>) => {
  const Page = lazy(load);
  return <Page />;
};

const pages: RouteObject[] = [
  { index: true, element: <Navigate to="/today" replace /> },
  { path: 'today/:date?', element: <Today /> },
  { path: 'calendar', element: page(() => import('../features/calendar/Calendar')) },
  { path: 'health/:tab?', element: page(() => import('../features/health/Health')) },
  { path: 'goals', element: page(() => import('../features/goals/Goals')) },
  { path: 'goals/:id', element: page(() => import('../features/goals/GoalPage')) },
  { path: 'placement/:tab?', element: page(() => import('../features/placement/Placement')) },
  { path: 'journal', element: page(() => import('../features/journal/Journal')) },
  { path: 'journal/vault', element: page(() => import('../features/journal/Vault')) },
  { path: 'journal/:id', element: page(() => import('../features/journal/EntryPage')) },
  { path: 'vision', element: page(() => import('../features/vision/VisionBoard')) },
  { path: 'habits', element: page(() => import('../features/habits/Habits')) },
  { path: 'focus', element: <Navigate to="/focus/timer" replace /> },
  { path: 'focus/:mode', element: page(() => import('../features/focus/Focus')) },
  { path: 'review/:period?', element: page(() => import('../features/review/Review')) },
  { path: 'year', element: page(() => import('../features/year/YearInColor')) },
  { path: 'tracking', element: <Navigate to="/tracking/daily" replace /> },
  { path: 'tracking/:span', element: page(() => import('../features/tracking/Tracking')) },
  { path: 'reset/:month?', element: page(() => import('../features/reset/MonthlyReset')) },
  { path: 'settings', element: page(() => import('../features/settings/Settings')) },
  { path: '*', element: <Navigate to="/today" replace /> },
];

// Addresses live after the #, so a refresh works on any host, from a folder, or offline.
export const router = createHashRouter([{ element: <Shell />, children: pages }]);
