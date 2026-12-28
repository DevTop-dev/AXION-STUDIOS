'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useSession } from '@/lib/client';
import type { Content } from '@/lib/types';

const LINKS = [['/', 'nav.home'], ['/games', 'nav.games'], ['/news', 'nav.news'], ['/studio', 'nav.studio'], ['/team', 'nav.team'], ['/support', 'nav.support']] as const;
export default function Nav({ text }: { text: Content }) {
  const path = usePathname();
  const { user, signedIn } = useSession();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);
  return (
    <header className="nav">
      <Link href="/" className="logo"><img src="/logo.svg" alt="" width={32} height={32} />AXION<span>STUDIOS</span></Link>
      <button className="burger" aria-expanded={open} onClick={() => setOpen(!open)}>Menu</button>
      <nav className={open ? 'open' : ''}>
        {LINKS.map(([h, l]) => <Link key={h} href={h} aria-current={(h === '/' ? path === '/' : path.startsWith(h)) ? 'page' : undefined}>{text[l]}</Link>)}
        <span className="spacer" />
        {user && user.role !== 'user' && <Link href="/admin">{user.role === 'developer' ? 'Developer' : 'Admin'}</Link>}
        {signedIn ? <Link href="/account" className="btn small ghost">{user?.username ?? 'My account'}</Link>
          : <Link href="/login" className="btn small ghost">Sign in</Link>}
        <LauncherButton small label={text['nav.launcher']} />
      </nav>
    </header>
  );
}
export function LauncherButton({ small, label = 'Get the launcher' }: { small?: boolean; label?: string }) {
  return <Link className={`btn ${small ? 'small' : ''}`} href="/download">{label}</Link>;
}
