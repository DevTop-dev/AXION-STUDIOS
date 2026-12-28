import Link from 'next/link';
import * as data from '@/lib/server/data';
import { Head, Avatar } from '@/components/Shared';
export const metadata = { title: 'Our Studio' };
export default async function Studio() {
  const [stats, team] = await Promise.all([data.stats(), data.team()]);
  const featured = team.find((m) => m.featured);
  return (
    <>
      <Head title="Our Studio">An independent studio with its own games and its own platform.</Head>
      <div className="wrap split section">
        <div><h2>What we do</h2><p className="lead">We develop for Windows and macOS. No mobile, tablet or console games.</p></div>
        <div><h2>How we release</h2><p>All our games are available in the AXION Launcher. It verifies files, downloads only changes on update, and uses the same account as the website.</p><Link className="btn ghost" href="/games">Our games</Link></div>
      </div>
      {featured && <section className="wrap section feature"><Avatar src={featured.avatar} name={featured.username} size={140} /><div><h2>Featured developer</h2><h3><Link href={`/team/${featured.username}`}>{featured.displayName || featured.username}</Link></h3><p>{featured.bio}</p></div></section>}
      {stats && <section className="wrap section"><h2>Platform statistics</h2><dl className="stats">
        <div><dt>Registered accounts</dt><dd>{stats.users}</dd></div><div><dt>Published games</dt><dd>{stats.games}</dd></div><div><dt>Downloaders</dt><dd>{stats.downloads}</dd></div><div><dt>Team members</dt><dd>{stats.team}</dd></div>
      </dl></section>}
    </>
  );
}
