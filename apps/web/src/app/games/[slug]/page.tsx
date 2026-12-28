import { notFound } from 'next/navigation';
import * as data from '@/lib/server/data';
import * as S from '@/lib/server/services';
import { date, rating, platformText } from '@/components/Shared';
import { mediaUrl, STATUS_LABEL } from '@/lib/types';
import Interactive from './Interactive';

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return { title: (await data.games()).find((g) => g.slug === slug)?.title ?? 'Game' };
}
export default async function GamePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const g = (await data.games()).find((x) => x.slug === slug);
  if (!g) notFound();
  const [versions, reviews] = await Promise.all([
    data.read((s) => S.versions(s, g.id), []),
    data.read((s) => s.list<any>('reviews', { gameId: g.id }), []),
  ]);
  const yt = g.trailer.match(/(?:v=|youtu\.be\/)([\w-]{11})/)?.[1];
  return (
    <>
      <section className="hero game" style={g.hero ? { backgroundImage: `url(${mediaUrl(g.hero)})` } : undefined}><div className="wrap"><h1>{g.title}</h1><p>{g.tagline}</p></div></section>
      <div className="wrap detail">
        <article>
          {yt && <iframe className="trailer" src={`https://www.youtube-nocookie.com/embed/${yt}`} title={`${g.title} trailer`} allowFullScreen />}
          {g.video && <video className="trailer" src={mediaUrl(g.video)} controls preload="metadata" />}
          <h2>About the game</h2><p className="prose">{g.description || 'Description coming soon.'}</p>
          {g.screenshots.length > 0 && <><h2>Screenshots</h2><div className="shots">{g.screenshots.map((s) => <a key={s} href={mediaUrl(s)} target="_blank"><img src={mediaUrl(s)} alt={`${g.title} gameplay`} loading="lazy" /></a>)}</div></>}
          <h2>System requirements</h2>
          <div className="split"><div><h3>Minimum</h3><p className="prose">{g.reqMin || 'Not specified yet.'}</p></div><div><h3>Recommended</h3><p className="prose">{g.reqRec || 'Not specified yet.'}</p></div></div>
          <h2>Changelog</h2>
          {versions.length ? versions.map((v) => <details key={v.id}><summary>{v.version}, {date(v.publishedAt ?? v.createdAt)}</summary><p className="prose">{v.changelog}</p></details>) : <p>No released version yet.</p>}
          <Interactive gameId={g.id} reviews={reviews.sort((a, b) => b.at - a.at)} />
        </article>
        <aside>
          {g.cover && <img className="cover" src={mediaUrl(g.cover)} alt={`${g.title} cover`} />}
          <Interactive gameId={g.id} playable={g.status === 'available' && !!g.currentVersion} />
          <dl>
            <dt>Status</dt><dd>{STATUS_LABEL[g.status]}</dd><dt>Release date</dt><dd>{date(g.releaseDate)}</dd><dt>Developer</dt><dd>{g.developer}</dd>
            <dt>Genre</dt><dd>{g.genre}</dd><dt>Platform</dt><dd>{platformText(g) || 'Not specified'}</dd><dt>Version</dt><dd>{g.currentVersion || 'No release'}</dd>
            {!!g.studioRating && <><dt>AXION rating</dt><dd>{g.studioRating.toFixed(1)} / 5</dd></>}<dt>Player rating</dt><dd>{rating(g) ? `${rating(g)} (${g.ratingCount})` : 'None yet'}</dd><dt>Downloaders</dt><dd>{g.downloads}</dd>
          </dl>
        </aside>
      </div>
    </>
  );
}
