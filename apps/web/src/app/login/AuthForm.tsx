'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createUserWithEmailAndPassword, sendPasswordResetEmail, signInWithEmailAndPassword, deleteUser, GoogleAuthProvider, signInWithPopup } from 'firebase/auth';
import { api, verifyEmail, fbAuth, form, useAction, useSession } from '@/lib/client';

export default function AuthForm({ mode }: { mode: 'login' | 'signup' | 'forgot' }) {
  const { run, busy, note } = useAction();
  const { refresh } = useSession();
  const router = useRouter();
  const submit = (f: Record<string, string>) => run(async () => {
    const auth = fbAuth();
    if (mode === 'forgot') { await sendPasswordResetEmail(auth, f.email!).catch((e) => { if (e.code !== 'auth/user-not-found') throw e; }); return 'If that account exists, we sent a password reset email.'; }
    if (mode === 'login') { await signInWithEmailAndPassword(auth, f.email!, f.password!); await refresh(); router.push('/account'); return; }
    if (f.password!.length < 8) throw new Error('The password needs at least 8 characters.');
    const { user } = await createUserWithEmailAndPassword(auth, f.email!, f.password!);
    try { await api('me', 'POST', { username: f.username, newsletter: f.newsletter === 'on' }); } catch (e) { await deleteUser(user); throw e; }
    await verifyEmail(); await refresh(); router.push('/account');
  });
  const google = () => run(async () => {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    await signInWithPopup(fbAuth(), provider);
    // first-time Google users pick their username on the account page
    await refresh(); router.push('/account');
  });
  const title = { login: 'Sign in', signup: 'Create account', forgot: 'Forgot password' }[mode];
  return (
    <div className="wrap auth"><h1>{title}</h1>
      <form className="stack" onSubmit={(e) => submit(form(e))}>
        {mode === 'signup' && <label>Username<input name="username" required minLength={3} maxLength={20} pattern="[A-Za-z0-9_]+" autoComplete="username" /></label>}
        <label>Email<input name="email" type="email" required autoComplete="email" /></label>
        {mode !== 'forgot' && <label>Password<input name="password" type="password" required minLength={mode === 'signup' ? 8 : 1} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} /></label>}
        {mode === 'signup' && <label className="check"><input type="checkbox" name="newsletter" />Email me news and updates from AXION STUDIOS</label>}
        <button className="btn" disabled={busy}>{mode === 'forgot' ? 'Send email' : title}</button>{note}
      </form>
      {mode !== 'forgot' && <><p className="or">or</p><button type="button" className="btn ghost google" disabled={busy} onClick={google}>Continue with Google</button></>}
      <p>{mode === 'login' ? <><Link href="/forgot">Forgot password</Link><br /><Link href="/signup">I do not have an account</Link></> : <Link href="/login">Back to sign in</Link>}</p>
    </div>
  );
}
