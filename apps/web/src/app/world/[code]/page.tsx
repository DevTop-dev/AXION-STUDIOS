import * as data from '@/lib/server/data';
import * as S from '@/lib/server/services';
import { Empty, date } from '@/components/Shared';
import Plan from './Plan';
export const metadata = { title: 'World' };
export const dynamic = 'force-dynamic';

export default async function WorldPage({ params }: { params: Promise<{ code: string }> }) {
  const code = (await params).code.toUpperCase();
  const w = await data.read((s) => S.getWorld(s, code), null);
  if (!w) return <div className="wrap section"><Empty title="No world has this code">Check the link you were sent.</Empty></div>;
  return (
    <div className="wrap section">
      <h1>{w.name}</h1>
      <p>Built by {w.author}, {date(w.createdAt)}. {w.pieces} pieces.</p>
      <p className="lead">To walk through it and play it: open AXION Builder, choose <strong>Open a link</strong> and paste this code: <strong>{code}</strong></p>
      <Plan data={w.data} />
      <p>The plan above is the world seen from the top.</p>
    </div>
  );
}
