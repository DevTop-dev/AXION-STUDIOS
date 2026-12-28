'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { EmailAuthProvider, reauthenticateWithCredential, sendPasswordResetEmail, signOut, updatePassword, verifyBeforeUpdateEmail } from 'firebase/auth';
import { api, verifyEmail, fbAuth, form, uploadImage, useAction, useSession } from '@/lib/client';
import { Avatar, Empty, date } from '@/components/Shared';
import { ROLE_LABEL } from '@/lib/types';

const TABS = { profile: 'Profile', games: 'My Games', history: 'Downloads', security: 'Security', tickets: 'Tickets' };
export default function Account() {
  const { ready, signedIn, verified, user, refresh } = useSession();
  const router = useRouter();
  const [tab, setTab] = useState<keyof typeof TABS>('profile');
  const [data, setData] = useState<any>(null);
  const { run, busy, note } = useAction();
  const load = useCallback(() => api('me/data').then(setData).catch(() => {}), []);
  useEffect(() => { if (ready && !signedIn) router.replace('/login'); else if (user) load(); }, [ready, signedIn, user, router, load]);
  if (!ready || !signedIn) return <div className="wrap section"><p>Loading…</p></div>;
  const out = async () => { await signOut(fbAuth()); router.push('/'); };
  if (!user) return (
    <div className="wrap auth"><h1>Choose a username</h1><form className="stack" onSubmit={(e) => { const f = form(e); run(async () => { await api('me', 'POST', { username: f.username, newsletter: f.newsletter === 'on' }); await refresh(); }); }}>
      <label>Username<input name="username" required /></label><label className="check"><input type="checkbox" name="newsletter" />Email me news and updates from AXION STUDIOS</label><button className="btn">Save</button>{note}</form></div>
  );
  return (
    <div className="wrap section">
      <div className="feature"><Avatar src={user.avatar ?? ''} name={user.username} /><div><h1>{user.username}</h1><p className="meta">{user.email}, {ROLE_LABEL[user.role]}</p></div><button className="btn ghost" onClick={out}>Sign out</button></div>
      {user.suspended && <p className="note err">Your account is suspended. You can write to us on the Support page.</p>}
      {!verified && <p className="note err">Your email is not verified yet. <button className="link" onClick={() => run(async () => { await verifyEmail(); return 'Email sent.'; })}>Resend email</button> <button className="link" onClick={() => run(async () => { await fbAuth().currentUser!.reload(); await fbAuth().currentUser!.getIdToken(true); await refresh(); })}>I have verified</button></p>}
      {data?.notifications.length > 0 && <ul className="notices">{data.notifications.slice(0, 5).map((n: any) => <li key={n.id}><Link href={`/games/${n.slug}`}>{n.title}</Link> <small>{date(n.at)}</small></li>)}</ul>}
      <div className="tabs" role="tablist">{Object.entries(TABS).map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k as keyof typeof TABS)}>{l}</button>)}</div>
      {note}
      {tab === 'profile' && <form className="stack" onSubmit={(e) => { const f = form(e); run(async () => { await api('me', 'PATCH', { displayName: f.displayName, bio: f.bio, newsletter: f.newsletter === 'on' }); await refresh(); return 'Profile saved.'; }); }}>
        <label>Profile picture<input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => { const file = e.target.files?.[0]; if (file) run(async () => { const avatar = await uploadImage(file, 'avatar'); await api('me', 'PATCH', { avatar, displayName: user.displayName ?? '', bio: user.bio ?? '' }); await refresh(); return 'Profile picture saved.'; }); }} /></label>
        <label>Display name<input name="displayName" defaultValue={user.displayName} maxLength={40} /></label>
        <label>Bio<textarea name="bio" rows={5} defaultValue={user.bio} maxLength={1000} /></label>
        <label className="check"><input type="checkbox" name="newsletter" defaultChecked={user.newsletter} />Email me news and updates</label>
        <button className="btn" disabled={busy}>Save profile</button></form>}
      {tab === 'games' && data && <>
        <h2>Library, recently played first</h2>
        {data.library.length ? <ul className="rows">{data.library.map((l: any) => <li key={l.id}><Link href={`/games/${l.game.slug}`}>{l.game.title}</Link><span>{l.lastPlayedAt ? `Last played: ${date(l.lastPlayedAt)}` : 'Not played yet'}</span></li>)}</ul> : <Empty title="Your library is empty">Games you install in the launcher show up here.</Empty>}
        <h2>Wishlist</h2>
        {data.wishlist.length ? <ul className="rows">{data.wishlist.map((l: any) => <li key={l.id}><Link href={`/games/${l.game.slug}`}>{l.game.title}</Link></li>)}</ul> : <p>Nothing on it yet.</p>}
      </>}
      {tab === 'history' && data && (data.downloads.length ? <ul className="rows">{data.downloads.map((d: any) => <li key={d.id}><span>{d.title} {d.version}</span><span>{date(d.at)}</span></li>)}</ul> : <Empty title="You have not downloaded anything yet" />)}
      {tab === 'security' && !fbAuth().currentUser?.providerData.some((p) => p.providerId === 'password') && <div>
        <h3>You sign in with Google</h3><p>Your password and email are managed in your Google account. The desktop launcher needs an AXION password: we can email you a link to set one.</p>
        <button className="btn" disabled={busy} onClick={() => run(async () => { await sendPasswordResetEmail(fbAuth(), user.email); return 'Email sent. Open the link to set your launcher password.'; })}>Email me a password link</button></div>}
      {tab === 'security' && fbAuth().currentUser?.providerData.some((p) => p.providerId === 'password') && <div className="split">
        <form className="stack" onSubmit={(e) => { const el = e.currentTarget; const f = form(e); run(async () => { const u = fbAuth().currentUser!; await reauthenticateWithCredential(u, EmailAuthProvider.credential(u.email!, f.current!)); if (f.password!.length < 8) throw new Error('The new password needs at least 8 characters.'); await updatePassword(u, f.password!); el.reset(); return 'Password changed. Other devices have been signed out.'; }); }}>
          <h3>Change password</h3><label>Current password<input type="password" name="current" required autoComplete="current-password" /></label><label>New password<input type="password" name="password" required minLength={8} autoComplete="new-password" /></label><button className="btn">Change password</button></form>
        <form className="stack" onSubmit={(e) => { const f = form(e); run(async () => { const u = fbAuth().currentUser!; await reauthenticateWithCredential(u, EmailAuthProvider.credential(u.email!, f.current!)); await verifyBeforeUpdateEmail(u, f.email!); return 'We sent a confirmation email to the new address.'; }); }}>
          <h3>Change email address</h3><label>New email<input type="email" name="email" required /></label><label>Current password<input type="password" name="current" required autoComplete="current-password" /></label><button className="btn">Change email</button></form>
      </div>}
      {tab === 'tickets' && data && (data.tickets.length ? data.tickets.map((t: any) => <details key={t.id}><summary>{t.subject} ({t.status === 'closed' ? 'closed' : t.status === 'answered' ? 'answered' : 'open'})</summary>
        {t.messages.map((m: any, i: number) => <p key={i} className="prose"><strong>{m.from === 'staff' ? 'Support' : 'You'}:</strong> {m.body}</p>)}
        <form className="stack" onSubmit={(e) => { const el = e.currentTarget; const f = form(e); run(async () => { await api(`tickets/${t.id}`, 'POST', f); el.reset(); await load(); return 'Sent.'; }); }}><label>Reply<textarea name="body" required rows={3} /></label><button className="btn small">Send reply</button></form></details>)
        : <Empty title="You have no tickets"><Link href="/support">New message on the Support page</Link></Empty>)}
    </div>
  );
}
