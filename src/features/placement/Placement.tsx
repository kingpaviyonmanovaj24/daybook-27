import { useEffect } from 'react';
import { Navigate, useLocation, useParams } from 'react-router';
import { Analytics } from './Analytics';
import { Interviews } from './Interviews';
import { Overview } from './Overview';
import { Planner } from './Planner';
import { ProblemDialog } from './Problems';
import { Projects } from './Projects';
import { TopicPage } from './TopicPage';
import { PageHeader, TabLinks } from '../../ui/display';

const TABS = [
  { to: '/placement', label: 'Overview', title: 'Placement preparation', lead: 'Where you stand, from what you have actually done.', view: () => <Overview /> },
  { to: '/placement/dsa', label: 'DSA', title: 'Data structures and algorithms', lead: 'One pattern at a time.', view: () => <TopicPage track="dsa" /> },
  { to: '/placement/language', label: 'Languages', title: 'Programming languages', lead: 'Know one deeply, and the others well enough.', view: () => <TopicPage track="language" /> },
  { to: '/placement/core', label: 'Core CS', title: 'Core computer science', lead: 'The questions every panel asks.', view: () => <TopicPage track="core" /> },
  { to: '/placement/ai', label: 'AI and ML', title: 'AI and machine learning', lead: 'Concepts first, then the projects that prove them.', view: () => <TopicPage track="ai" /> },
  { to: '/placement/projects', label: 'Projects', title: 'Projects', lead: 'Proof that you can build.', view: () => <Projects /> },
  { to: '/placement/interviews', label: 'Interviews', title: 'Interview preparation', lead: 'Say it out loud before it counts.', view: () => <Interviews /> },
  { to: '/placement/planner', label: 'Planner', title: 'Study planner', lead: 'A little each day beats a lot at the end.', view: () => <Planner /> },
  { to: '/placement/analytics', label: 'Analytics', title: 'Analytics', lead: 'Only what you recorded, nothing estimated.', view: () => <Analytics /> },
] as const;

export default function Placement() {
  const { tab } = useParams();
  const { hash } = useLocation();
  const here = TABS.find((t) => t.to === (tab ? `/placement/${tab}` : '/placement'));
  useEffect(() => {
    if (here) document.title = `${here.title} \u00b7 DAYBOOK 2027`;
  }, [here]);
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [hash]);
  if (!here) return <Navigate to="/placement" replace />;
  return (
    <>
      <PageHeader title={here.title} lead={here.lead} />
      <div className="rise mb-5 max-w-full">
        <TabLinks label="Placement preparation" items={TABS} className="w-fit" />
      </div>
      <div key={here.to}>{here.view()}</div>
      <ProblemDialog />
    </>
  );
}
