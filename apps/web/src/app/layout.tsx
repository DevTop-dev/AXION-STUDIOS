import type { Metadata } from 'next';
import Link from 'next/link';
import '@fontsource-variable/archivo/wdth.css';
import './globals.css';
import Nav from '@/components/Nav';
import { SessionProvider } from '@/lib/client';
import { isConfigured } from '@/lib/server/context';

export const metadata: Metadata = { title: { default: 'AXION STUDIOS', template: '%s | AXION STUDIOS' }, description: 'Premium independent game development studio. We create worlds.' };
export const dynamic = 'force-dynamic';

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en"><body>
      <SessionProvider>
        {!isConfigured() && <p className="banner">The backend is not connected yet: accounts, games and tickets will work once Firebase is set up.</p>}
        <Nav />
        <main>{children}</main>
        <footer className="foot wrap">
          <div><strong>AXION STUDIOS</strong><p>WE CREATE WORLDS.</p><p>Games for Windows and macOS.</p></div>
          <nav><Link href="/games">Games</Link><Link href="/news">News</Link><Link href="/studio">Our Studio</Link><Link href="/support">Support</Link><Link href="/download">Launcher</Link></nav>
        </footer>
        <div className="devtop">powered by DevTop <a href="https://devtopmainsite.vercel.app/" target="_blank" rel="noopener">Go to our page</a></div>
      </SessionProvider>
    </body></html>
  );
}
