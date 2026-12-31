import { useEffect } from 'react';
import { Navigate, useParams } from 'react-router';
import { Moods } from './Moods';
import { Movement } from './Movement';
import { Overview } from './Overview';
import { Sleep } from './Sleep';
import { Water } from './Water';
import { PageHeader, TabLinks } from '../../ui/display';

const TABS = [
  { to: '/health', label: 'Overview', lead: 'Consistency over perfection. Log what you can, and leave the rest.', View: Overview },
  { to: '/health/water', label: 'Water', lead: 'One glass at a time.', View: Water },
  { to: '/health/sleep', label: 'Sleep', lead: 'Steady nights make the days easier.', View: Sleep },
  { to: '/health/movement', label: 'Movement', lead: 'Any kind, any length.', View: Movement },
  { to: '/health/mood', label: 'Mood', lead: 'Noticing is enough.', View: Moods },
] as const;

export default function Health() {
  const { tab } = useParams();
  const here = TABS.find((t) => t.to === (tab ? `/health/${tab}` : '/health'));
  useEffect(() => {
    if (here) document.title = `${tab ? here.label : 'Health'} \u00b7 DAYBOOK 2027`;
  }, [here, tab]);
  if (!here) return <Navigate to="/health" replace />;
  return (
    <>
      <PageHeader title={tab ? here.label : 'Health'} lead={here.lead}>
        <TabLinks label="Health" items={TABS} />
      </PageHeader>
      <here.View key={here.to} />
    </>
  );
}
