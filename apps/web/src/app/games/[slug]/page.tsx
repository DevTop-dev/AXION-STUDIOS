import * as data from '@/lib/server/data';
import * as S from '@/lib/server/services';
import GameView from './GameView';
import Restricted from './Restricted';

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return { title: (await data.games()).find((g) => g.slug === slug)?.title ?? 'Game' };
}
export default async function GamePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const g = (await data.games()).find((x) => x.slug === slug);
  if (!g) return <Restricted slug={slug} />;   // perhaps only some may see it: the browser asks as itself
  const [versions, reviews] = await Promise.all([
    data.read((s) => S.versions(s, g.id), []),
    data.read((s) => s.list<any>('reviews', { gameId: g.id }), []),
  ]);
  return <GameView g={g} versions={versions} reviews={reviews} />;
}
