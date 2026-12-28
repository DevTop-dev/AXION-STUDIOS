'use client';
import { useState } from 'react';
import { useSession } from '@/lib/client';
import { isAdmin } from '@/lib/types';
import Games from './Games';
import { Overview, Users, NewsAdmin, Tickets, Audit, SiteText, Setup } from './Panels';

export default function Admin() {
  const { ready, user, verified } = useSession();
  const admin = isAdmin(user?.role);
  const tabs = admin ? ['Overview', 'Games', 'Users', 'News', 'Support', 'Site text', 'Setup', 'Audit log'] : ['Games'];
  const [tab, setTab] = useState('');
  const active = tabs.includes(tab) ? tab : tabs[0]!;
  if (!ready) return <div className="wrap section"><p>Loading…</p></div>;
  // Display only; the server checks every read and action too.
  if (!user || user.role === 'user' || user.suspended || !verified) return <div className="wrap section"><h1>No access</h1><p>This area needs an Administrator or Game Builder account with a verified email.</p></div>;
  return (
    <div className="wrap dash">
      <nav aria-label="Dashboard"><h2>{admin ? 'Admin' : 'Game Builder'}</h2>{tabs.map((t) => <button key={t} aria-current={t === active ? 'page' : undefined} onClick={() => setTab(t)}>{t}</button>)}</nav>
      <div>
        {active === 'Overview' && <Overview />}{active === 'Games' && <Games admin={admin} />}{active === 'Users' && <Users />}
        {active === 'News' && <NewsAdmin />}{active === 'Support' && <Tickets />}{active === 'Site text' && <SiteText />}{active === 'Setup' && <Setup />}{active === 'Audit log' && <Audit />}
      </div>
    </div>
  );
}
