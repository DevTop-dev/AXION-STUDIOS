'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { api, form, useAction, useSession } from '@/lib/client';
import { LauncherButton } from '@/components/Nav';
import { isAdmin } from '@/lib/types';

type Review = { id: string; userId: string; username: string; rating: number; body: string };
export default function Interactive({ gameId, playable, reviews }: { gameId: string; playable?: boolean; reviews?: Review[] }) {
  const { signedIn, user } = useSession();
  const { run, busy, note } = useAction();
  const router = useRouter();
  const [wished, setWished] = useState(false);
  useEffect(() => { if (signedIn && !reviews) api('me/data').then((d) => setWished(d.wishlist.some((w: any) => w.gameId === gameId))).catch(() => {}); }, [signedIn, gameId, reviews]);
  if (!reviews) return (
    <div className="buybox">
      {playable ? <><a className="btn" href={`axion://game/${gameId}`}>Play in the launcher</a><LauncherButton /><p>Games install and start only through the AXION Launcher.</p></> : <p>This game cannot be downloaded yet.</p>}
      {signedIn ? <button className="btn ghost" disabled={busy} onClick={() => run(async () => { setWished((await api(`wishlist/${gameId}`, 'POST')).added); })}>{wished ? 'Remove from wishlist' : 'Add to wishlist'}</button>
        : <Link className="btn ghost" href="/login">Sign in to use the wishlist</Link>}
      {note}
    </div>
  );
  return (
    <section>
      <h2>Reviews</h2>
      {!reviews.length && <p>No reviews yet.</p>}
      {reviews.map((r) => <blockquote key={r.id}><strong>{r.username}</strong> {r.rating} / 5<p>{r.body}</p>
        {(isAdmin(user?.role) || user?.id === r.userId) && <button className="link" onClick={() => run(async () => { await api(`reviews/${r.id}`, 'DELETE'); router.refresh(); })}>Delete</button>}</blockquote>)}
      {signedIn && <form className="stack" onSubmit={(e) => { const f = form(e); run(async () => { await api(`reviews/${gameId}`, 'POST', f); router.refresh(); return 'Review saved.'; }); }}>
        <label>Score<select name="rating" defaultValue="5">{[5, 4, 3, 2, 1].map((n) => <option key={n}>{n}</option>)}</select></label>
        <label>Your review<textarea name="body" rows={4} maxLength={1500} /></label>
        <button className="btn" disabled={busy}>Submit review</button>{note}
      </form>}
    </section>
  );
}
