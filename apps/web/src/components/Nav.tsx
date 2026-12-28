'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useSession } from '@/lib/client';

const LINKS = [['/', 'Home'], ['/games', 'Games'], ['/news', 'News'], ['/studio', 'Our Studio'], ['/team', 'Team'], ['/support', 'Support']] as const;
export default function Nav() {
  const path = usePathname();
  const { user, signedIn } = useSession();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);
  return (
    <header className="nav">
      <Link href="/" className="logo">AXION<span>STUDIOS</span></Link>
      <button className="burger" aria-expanded={open} onClick={() => setOpen(!open)}>Menu</button>
      <nav className={open ? 'open' : ''}>
        {LINKS.map(([h, l]) => <Link key={h} href={h} aria-current={(h === '/' ? path === '/' : path.startsWith(h)) ? 'page' : undefined}>{l}</Link>)}
        <span className="spacer" />
        {user && user.role !== 'user' && <Link href="/admin">{user.role === 'developer' ? 'Developer' : 'Admin'}</Link>}
        {signedIn ? <Link href="/account" className="btn small ghost">{user?.username ?? 'My account'}</Link>
          : <Link href="/login" className="btn small ghost">Sign in</Link>}
        <LauncherButton small />
      </nav>
    </header>
  );
}
export function LauncherButton({ small }: { small?: boolean }) {
  return <Link className={`btn ${small ? 'small' : ''}`} href="/download">Get the launcher</Link>;
}
