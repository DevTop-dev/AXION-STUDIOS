import { Head } from '@/components/Shared';
export const metadata = { title: 'Download Launcher' };
// Installers appear here only once their URL is configured; nothing is faked.
const BUILDS = [
  { os: 'Windows', note: 'Windows PC', url: process.env.NEXT_PUBLIC_LAUNCHER_WINDOWS_URL },
  { os: 'macOS', note: 'Mac', url: process.env.NEXT_PUBLIC_LAUNCHER_MAC_URL },
];
export default function Download() {
  return <><Head title="AXION Launcher">One account and one library for every AXION game on Windows and macOS.</Head>
    <div className="wrap split section">{BUILDS.map((b) => <section key={b.os} className="panel"><h2>{b.os}</h2><p>{b.note}</p>
      {b.url ? <a className="btn" href={b.url}>Download for {b.os}</a> : <><span className="btn disabled">Not released yet</span><p><small>The {b.os} installer is still in development.</small></p></>}
    </section>)}</div></>;
}
