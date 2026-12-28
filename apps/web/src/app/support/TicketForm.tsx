'use client';
import { api, form, useAction, useSession } from '@/lib/client';
export default function TicketForm() {
  const { signedIn } = useSession();
  const { run, busy, note } = useAction();
  return (
    <form className="stack" onSubmit={(e) => { const el = e.currentTarget; const f = form(e); run(async () => { await api('tickets', 'POST', f); el.reset(); return signedIn ? 'Sent. You will find the reply on your Account page.' : 'Sent. We will reply to the email you gave.'; }); }}>
      <label>Topic<select name="category"><option value="contact">Contact (general question)</option><option value="bug">Bug Report</option><option value="technical">Technical Support</option><option value="account">Account Issues</option></select></label>
      {!signedIn && <label>Your email<input name="email" type="email" required /></label>}
      <label>Subject<input name="subject" required minLength={3} maxLength={120} /></label>
      <label>Message<textarea name="body" rows={7} required minLength={10} maxLength={5000} placeholder="For bugs, include the game name, version and steps." /></label>
      <input name="website" className="trap" tabIndex={-1} autoComplete="off" aria-hidden />
      <button className="btn" disabled={busy}>Send message</button>{note}
    </form>
  );
}
