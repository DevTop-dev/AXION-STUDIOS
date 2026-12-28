import { notFound } from 'next/navigation';
import * as data from '@/lib/server/data';
import { Avatar, Poster } from '@/components/Shared';
import { ROLE_LABEL } from '@/lib/types';
export default async function Member({ params }: { params: Promise<{ username: string }> }) {
  const { username } = await params;
  const m = (await data.team()).find((x) => x.username.toLowerCase() === username.toLowerCase());
  if (!m) notFound();
  const games = (await data.games()).filter((g) => g.members.includes(m.id));
  return <div className="wrap section">
    <div className="feature"><Avatar src={m.avatar} name={m.username} size={180} /><div><h1>{m.displayName || m.username}</h1><p className="meta">{m.position || 'No position set'}, {ROLE_LABEL[m.role]}</p><p className="prose">{m.bio || 'No bio yet.'}</p></div></div>
    {games.length > 0 && <><h2>Projektek</h2><div className="grid">{games.map((g) => <Poster key={g.id} game={g} />)}</div></>}
  </div>;
}
