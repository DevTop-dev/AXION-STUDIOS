import Link from 'next/link';
import Reveal from '@/components/Reveal';
import * as data from '@/lib/server/data';
import { LauncherButton } from '@/components/Nav';
import { Row, NewsList, Empty, Avatar, date } from '@/components/Shared';
import { mediaUrl, ROLE_LABEL, STATUS_LABEL } from '@/lib/types';

export default async function Home() {
  const [games, news, team] = await Promise.all([data.games(), data.news(), data.team()]);
  const featured = games.filter((g) => g.featured);
  const hero = featured[0] ?? games[0];
  const available = games.filter((g) => g.status === 'available');
  return (
    <>
      {hero ? (
        <section className={hero.hero ? 'hero' : 'hero horizon'} style={hero.hero ? { backgroundImage: `url(${mediaUrl(hero.hero)})` } : undefined}>
          <div className="wrap"><h1>{hero.title}</h1><p>{hero.tagline}</p><p className="meta">{STATUS_LABEL[hero.status]}, {date(hero.releaseDate)}</p>
            <div className="actions"><Link className="btn" href={`/games/${hero.slug}`}>View game</Link><LauncherButton /></div></div>
        </section>
      ) : (
        <section className="hero horizon">
          <div className="wrap"><Reveal><h1>We create<br />worlds.</h1><p>AXION STUDIOS is an independent game development company building for Windows and macOS.</p>
            <div className="actions"><Link className="btn" href="/studio">Meet the studio</Link><Link className="btn ghost" href="/signup">Create account</Link></div></Reveal></div>
        </section>
      )}
      {!games.length && <div className="wrap section"><Empty title="No published games yet">An admin or a Game Builder can add the first one from the dashboard.</Empty></div>}
      <Row title="Latest Games" games={games} />
      <Row title="Featured Games" games={featured} />
      {featured.slice(1, 3).map((g) => (
        <Link key={g.id} href={`/games/${g.slug}`} className="billboard wrap" style={g.hero ? { backgroundImage: `url(${mediaUrl(g.hero)})` } : undefined}><h2>{g.title}</h2><p>{g.tagline}</p></Link>
      ))}
      <Row title="Most Popular" games={available.filter((g) => g.downloads > 0).sort((a, b) => b.downloads - a.downloads)} />
      <Row title="Coming Soon" games={games.filter((g) => g.status === 'coming_soon')} />
      <Row title="Recently Released" games={available.filter((g) => g.releaseDate).sort((a, b) => b.releaseDate.localeCompare(a.releaseDate))} />
      <Row title="Upcoming Projects" games={games.filter((g) => g.status === 'in_development')} />
      <section className="wrap section split">
        <div><h2>About the studio</h2><p className="lead">AXION is an independent game development studio. We build for Windows and macOS, with no mobile or console releases.</p>
          <p>Our games come through our own launcher: one account, one library, automatic updates.</p><Link className="btn ghost" href="/studio">More about the studio</Link></div>
        <div><h2>News and announcements</h2>{news.length ? <NewsList items={news.slice(0, 3)} /> : <Empty title="No news yet" />}</div>
      </section>
      {team.length > 0 && <section className="wrap section"><h2>Our development team</h2><div className="people">{team.slice(0, 6).map((m) => (
        <Link key={m.id} href={`/team/${m.username}`}><Avatar src={m.avatar} name={m.username} /><strong>{m.displayName || m.username}</strong><small>{m.position || ROLE_LABEL[m.role]}</small></Link>
      ))}</div></section>}
    </>
  );
}
