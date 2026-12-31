import { useEffect } from 'react';
import { Navigate, useParams } from 'react-router';
import { Stopwatch } from './Stopwatch';
import { FocusTimer } from './FocusTimer';
import { setRoom, useRoom } from '../../app/room';
import { PageHeader, TabLinks } from '../../ui/display';

const TABS = [
  { to: '/focus/timer', label: 'Focus timer' },
  { to: '/focus/stopwatch', label: 'Stopwatch' },
];

export default function Focus() {
  const { mode } = useParams();
  const quiet = useRoom((r) => r.quiet);
  useEffect(() => {
    const leave = (e: KeyboardEvent) => e.key === 'Escape' && setRoom({ quiet: false, alone: false });
    addEventListener('keydown', leave);
    return () => {
      removeEventListener('keydown', leave);
      setRoom({ quiet: false, alone: false });
    };
  }, []);
  if (mode !== 'timer' && mode !== 'stopwatch') return <Navigate to="/focus/timer" replace />;
  return (
    <>
      {!quiet && (
        <PageHeader title={mode === 'timer' ? 'Focus' : 'Stopwatch'} lead={mode === 'timer' ? 'One thing at a time, for as long as the light takes to cross the ridge.' : 'For runs, mock tests and anything without an ending yet.'}>
          <TabLinks items={TABS} label="Focus tools" />
        </PageHeader>
      )}
      {mode === 'timer' ? <FocusTimer /> : <Stopwatch />}
    </>
  );
}
