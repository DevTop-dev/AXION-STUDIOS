'use client';
import { api, useAction } from '@/lib/client';

export default function Unsubscribe() {
  const { run, note, busy } = useAction();
  return <div className="wrap auth"><h1>Unsubscribe</h1><p>Stop receiving news emails from AXION STUDIOS. Account emails such as login codes still arrive.</p>
    <button className="btn" disabled={busy} onClick={() => run(async () => { const q = new URLSearchParams(location.search); await api('unsubscribe', 'POST', { u: q.get('u'), t: q.get('t') }); return 'Done. You will not get news emails anymore.'; })}>Unsubscribe me</button>{note}</div>;
}
