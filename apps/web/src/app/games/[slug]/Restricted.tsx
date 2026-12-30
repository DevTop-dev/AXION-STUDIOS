'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api, useSession } from '@/lib/client';
import { Empty } from '@/components/Shared';
import GameView from './GameView';

export default function Restricted({ slug }: { slug: string }) {
  const { ready, signedIn, user } = useSession();
  const [data, setData] = useState<any>(undefined);
  useEffect(() => {
    if (!ready) return;
    if (!signedIn) { setData(null); return; }
    api(`games/restricted/${slug}`).then(setData).catch(() => setData(null));
  }, [ready, signedIn, user?.id, slug]);
  if (data === undefined) return <div className="wrap section"><p>Loading...</p></div>;
  if (!data) return <div className="wrap section"><Empty title="Game not found">{signedIn ? 'It does not exist, or your account may not see it.' : <><Link href="/login">Sign in</Link> if this game was shared with you.</>}</Empty></div>;
  return <GameView g={data.game} versions={data.versions} reviews={data.reviews} />;
}
