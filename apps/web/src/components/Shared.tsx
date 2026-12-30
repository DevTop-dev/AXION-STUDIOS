import Link from 'next/link';
import { mediaUrl, VISIBILITY_LABEL, PLATFORM_LABEL, STATUS_LABEL, KIND_LABEL, type Game, type News } from '@/lib/types';

export const date = (v: string | number) => (v ? new Date(v).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }) : 'No date yet');
export const platformText = (g: Game) => (g.platforms ?? []).map((p) => PLATFORM_LABEL[p]).join(', ');
export const rating = (g: Game) => (g.ratingCount ? `${(g.ratingSum / g.ratingCount).toFixed(1)} / 5` : '');
export function Poster({ game }: { game: Game }) {
  return (
    <Link href={`/games/${game.slug}`} className="poster">
      <div className="art" style={game.cover ? { backgroundImage: `url(${mediaUrl(game.cover)})` } : undefined}>{!game.cover && <span>{game.title}</span>}</div>
      <strong>{game.title}</strong>
      {!!game.visibility && game.visibility !== 'everyone' && <small>{VISIBILITY_LABEL[game.visibility]}</small>}
      <small>{platformText(game)}</small>
      <small>{game.genre}, {STATUS_LABEL[game.status].toLowerCase()}{rating(game) && `, ${rating(game)}`}</small>
    </Link>
  );
}
export function Row({ title, games }: { title: string; games: Game[] }) {
  if (!games.length) return null;
  return <section className="wrap section"><h2>{title}</h2><div className="shelf">{games.slice(0, 8).map((g) => <Poster key={g.id} game={g} />)}</div></section>;
}
export function NewsList({ items }: { items: News[] }) {
  return (
    <ul className="newslist">
      {items.map((n) => (
        <li key={n.id}><Link href={`/news/${n.slug}`}>
          <div className="thumb" style={n.cover ? { backgroundImage: `url(${mediaUrl(n.cover)})` } : undefined} />
          <div><h3>{n.title}</h3><p>{n.excerpt}</p><small>{KIND_LABEL[n.kind]}, {date(n.publishedAt)}</small></div>
        </Link></li>
      ))}
    </ul>
  );
}
export const Empty = ({ title, children }: { title: string; children?: React.ReactNode }) => <div className="empty"><h3>{title}</h3>{children && <p>{children}</p>}</div>;
export const Head = ({ title, children }: { title: string; children?: React.ReactNode }) => <header className="wrap pagehead"><h1>{title}</h1>{children && <p>{children}</p>}</header>;
export const Avatar = ({ src, name, size = 96 }: { src: string; name: string; size?: number }) => (
  <span className="avatar" style={{ width: size, height: size, fontSize: size / 2.5, backgroundImage: src ? `url(${mediaUrl(src)})` : undefined }} aria-label={name}>{!src && name[0]?.toUpperCase()}</span>
);
