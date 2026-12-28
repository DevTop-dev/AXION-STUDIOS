'use client';
import { useEffect, type ReactNode } from 'react';
import { signOut } from 'firebase/auth';
import { api, fbAuth, form, useAction, useSession } from '@/lib/client';

/** After a password sign-in, asks for the emailed code before showing anything else. */
export default function CodeGate({ children }: { children: ReactNode }) {
  const { codeRequired, refresh } = useSession();
  const { run, note, busy } = useAction();
  useEffect(() => { if (codeRequired) run(async () => { await api('auth/code', 'POST'); return 'We emailed you a 6 digit code.'; }); }, [codeRequired]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!codeRequired) return children;
  return <div className="wrap auth"><h1>Enter your login code</h1>
    <form className="stack" onSubmit={(e) => { const f = form(e); run(async () => { await api('auth/code/verify', 'POST', f); await refresh(); }); }}>
      <label>Code<input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="\\d{6}" maxLength={6} required /></label>
      <button className="btn" disabled={busy}>Continue</button>{note}
    </form>
    <p><button className="link" onClick={() => run(async () => { await api('auth/code', 'POST'); return 'Check your inbox. A new code can be sent once a minute.'; })}>Send the code again</button><br /><button className="link" onClick={() => signOut(fbAuth())}>Sign out</button></p>
  </div>;
}
