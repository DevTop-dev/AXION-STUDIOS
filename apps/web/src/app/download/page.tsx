import * as data from '@/lib/server/data';
import { Head } from '@/components/Shared';
export const metadata = { title: 'Download Launcher' };
// Installers appear here only once their URL is configured; nothing is faked.
const BUILDS = [
  { os: 'Windows', note: 'Windows 10 or 11, 64-bit. If Windows SmartScreen appears, choose More info, then Run anyway.', url: process.env.NEXT_PUBLIC_LAUNCHER_WINDOWS_URL },
  { os: 'macOS', note: 'Intel and Apple silicon. On first launch, right-click the app and choose Open.', url: process.env.NEXT_PUBLIC_LAUNCHER_MAC_URL },
];
export default async function Download() {
  const t = await data.content();
  return <><Head title={t['download.title']}>{t['download.intro']}</Head>
    <div className="wrap split section">{BUILDS.map((b) => <section key={b.os} className="panel"><h2>{b.os}</h2><p>{b.note}</p>
      {b.url ? <a className="btn" href={b.url}>Download for {b.os}</a> : <><span className="btn disabled">Not released yet</span><p><small>The {b.os} installer is still in development.</small></p></>}
    </section>)}</div></>;
}
