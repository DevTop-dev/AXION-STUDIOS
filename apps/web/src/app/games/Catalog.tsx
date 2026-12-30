'use client';
import { useEffect, useState } from 'react';
import { api, useSession } from '@/lib/client';
import { Poster, Empty } from '@/components/Shared';
import { PLATFORM_LABEL, STATUS_LABEL, type Game, type Platform } from '@/lib/types';

export default function Catalog({ games: open }: { games: Game[] }) {
  const { signedIn, user } = useSession();
  const [mine, setMine] = useState<Game[]>([]);
  useEffect(() => { if (signedIn) api<Game[]>('games/restricted').then(setMine).catch(() => setMine([])); else setMine([]); }, [signedIn, user?.id]);
  const games = [...open, ...mine];
  const [q, setQ] = useState(''); const [genre, setGenre] = useState(''); const [status, setStatus] = useState(''); const [sort, setSort] = useState('new'); const [platform, setPlatform] = useState('');
  const by: Record<string, (a: Game, b: Game) => number> = {
    new: (a, b) => b.createdAt - a.createdAt, popular: (a, b) => b.downloads - a.downloads, name: (a, b) => a.title.localeCompare(b.title, 'en'),
    rating: (a, b) => b.ratingSum / (b.ratingCount || 1) - a.ratingSum / (a.ratingCount || 1),
  };
  const list = games.filter((g) => (!q || `${g.title} ${g.tagline}`.toLowerCase().includes(q.toLowerCase())) && (!genre || g.genre === genre) && (!status || g.status === status) && (!platform || g.platforms?.includes(platform as Platform))).sort(by[sort]);
  return (
    <div className="wrap">
      <div className="filters">
        <input type="search" placeholder="Search games" aria-label="Search" value={q} onChange={(e) => setQ(e.target.value)} />
        <select aria-label="Category" value={genre} onChange={(e) => setGenre(e.target.value)}><option value="">All categories</option>{[...new Set(games.map((g) => g.genre))].map((g) => <option key={g}>{g}</option>)}</select>
        <select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">All statuses</option>{Object.entries(STATUS_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        <select aria-label="Platform" value={platform} onChange={(e) => setPlatform(e.target.value)}><option value="">All platforms</option>{Object.entries(PLATFORM_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        <select aria-label="Sort" value={sort} onChange={(e) => setSort(e.target.value)}><option value="new">Newest</option><option value="popular">Most popular</option><option value="rating">Top rated</option><option value="name">By name</option></select>
      </div>
      {list.length ? <div className="grid">{list.map((g) => <Poster key={g.id} game={g} />)}</div>
        : <Empty title={games.length ? 'No games match your filters' : 'No published games yet'}>{games.length ? 'Try loosening the filters.' : 'The first one will appear here once it is added.'}</Empty>}
    </div>
  );
}
