'use client';
import { useCallback, useEffect, useState } from 'react';
import { api, form, uploadImage, useAction, useSession } from '@/lib/client';
import { date, Empty } from '@/components/Shared';
import { CONTENT, withDefaults, isAdmin, KIND_LABEL, ROLE_LABEL, type News, type Ticket, type User } from '@/lib/types';

export function useLoad<T>(path: string) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const reload = useCallback(() => api<T>(path).then((d) => { setData(d); setError(''); }).catch((e) => setError(e.message)), [path]);
  useEffect(() => { reload(); }, [reload]);
  return { data, error, reload };
}
export function Overview() {
  const { data, error } = useLoad<any>('admin/analytics');
  if (!data) return <p>{error || 'Loading…'}</p>;
  const max = Math.max(1, ...Object.values<number>(data.byDay));
  return <>
    <h1>Overview</h1>
    <dl className="stats">{[['Users', data.users], ['Games', data.games], ['Downloaders', data.downloads], ['Active players, 7 days', data.active7d], ['Open tickets', data.openTickets]].map(([l, v]) => <div key={l}><dt>{l}</dt><dd>{v}</dd></div>)}</dl>
    <h3>New downloads, last 30 days</h3>
    <div className="bars">{Object.entries<number>(data.byDay).map(([d, n]) => <i key={d} title={`${d}: ${n}`} style={{ height: `${(n / max) * 100}%` }} />)}</div>
    <h3>Downloaders per game</h3><ul className="rows">{data.byGame.map((g: any) => <li key={g.title}><span>{g.title}</span><span>{g.downloads}</span></li>)}</ul>
    <h3>Recent activity</h3>{data.activity.length ? <ul className="rows">{data.activity.map((a: any, i: number) => <li key={i}><span>{a.text}</span><span>{new Date(a.at).toLocaleString('en-US')}</span></li>)}</ul> : <p>No activity yet.</p>}
  </>;
}
export function Users() {
  const [q, setQ] = useState('');
  const { data, error, reload } = useLoad<(User & { verified: boolean })[]>(`admin/users?q=${encodeURIComponent(q)}`);
  const { run, note } = useAction();
  const { user: me } = useSession();
  const patch = (id: string, body: object) => run(async () => { await api(`admin/users/${id}`, 'PATCH', body); await reload(); return 'Saved.'; });
  const act = (path: string, done: string) => run(async () => { await api(path, 'POST'); await reload(); return done; });
  return <>
    <h1>Users</h1>
    <details><summary>Add a user</summary>
      <form className="stack" onSubmit={(e) => { const el = e.currentTarget; const f = form(e); run(async () => { const r = await api('admin/users', 'POST', f); el.reset(); await reload(); return !r.needsPassword ? 'User added as verified.' : r.emailed ? 'User added as verified. We emailed them a link to set a password.' : 'User added as verified, but the email failed. They can use Forgot password.'; }); }}>
        <label>Email<input name="email" type="email" required autoComplete="off" /></label>
        <label>Username<input name="username" required minLength={3} maxLength={20} pattern="[A-Za-z0-9_]+" autoComplete="off" /></label>
        <label>Password (leave empty to email them a link)<input name="password" type="password" minLength={8} autoComplete="new-password" /></label>
        <button className="btn">Add verified user</button>
      </form>
    </details>
    <input type="search" placeholder="Search by name or email" value={q} onChange={(e) => setQ(e.target.value)} />{note}{error && <p className="note err">{error}</p>}
    <div className="scroll"><table><thead><tr><th>User</th><th>Role</th><th>Position</th><th>Featured</th><th>Status</th></tr></thead><tbody>
      {data?.map((u) => <tr key={u.id}><td><strong>{u.username}</strong><br /><small>{u.email}, {date(u.createdAt)}</small><br />{u.verified ? <small>Verified</small> : <><small>Not verified</small>{' '}
          <button className="link" onClick={() => act(`admin/users/${u.id}/verify`, `${u.username} is now verified.`)}>Mark verified</button>{' '}
          <button className="link" onClick={() => act(`admin/users/${u.id}/verify-email`, `Verification email sent to ${u.email}.`)}>Send verification email</button></>}</td>
        <td><select aria-label="Role" value={u.role} disabled={u.id === me?.id || (me?.role !== 'owner' && isAdmin(u.role))} onChange={(e) => patch(u.id, { role: e.target.value })}>{Object.entries(ROLE_LABEL).filter(([v]) => me?.role === 'owner' || isAdmin(u.role) || v === 'user' || v === 'developer').map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></td>
        <td><input aria-label="Position" defaultValue={u.position} onBlur={(e) => e.target.value !== (u.position ?? '') && patch(u.id, { position: e.target.value })} /></td>
        <td><input type="checkbox" aria-label="Featured developer" checked={!!u.featured} onChange={(e) => patch(u.id, { featured: e.target.checked })} /></td>
        <td><button className="btn small ghost" disabled={u.id === me?.id || (u.role === 'owner' && me?.role !== 'owner')} onClick={() => patch(u.id, { suspended: !u.suspended })}>{u.suspended ? 'Restore' : 'Suspend'}</button></td></tr>)}
    </tbody></table></div>
  </>;
}
export function NewsAdmin() {
  const { data, reload } = useLoad<News[]>('admin/news');
  const { run, note, busy } = useAction();
  const [edit, setEdit] = useState<Partial<News> | null>(null);
  const [send, setSend] = useState<News | null>(null);
  if (edit) return <form className="stack" key={edit.id ?? 'new'} onSubmit={(e) => { const f = form(e); run(async () => { await api(edit.id ? `admin/news/${edit.id}` : 'admin/news', edit.id ? 'PUT' : 'POST', { ...f, cover: edit.cover ?? '', published: f.published === 'on' }); await reload(); setEdit(null); }); }}>
    <h1>{edit.id ? 'Edit article' : 'New article'}</h1>
    <label>Title<input name="title" defaultValue={edit.title} required /></label>
    <label>Type<select name="kind" defaultValue={edit.kind ?? 'news'}>{Object.entries(KIND_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
    <label>Summary<textarea name="excerpt" rows={2} defaultValue={edit.excerpt} required /></label>
    <label>Body<textarea name="body" rows={14} defaultValue={edit.body} required /></label>
    <label>Cover image<input type="file" accept="image/*" onChange={(e) => { const file = e.target.files?.[0]; if (file) run(async () => { const cover = await uploadImage(file, 'news'); setEdit((x) => ({ ...x, cover })); return 'Image uploaded.'; }); }} /></label>
    <label className="check"><input type="checkbox" name="published" defaultChecked={edit.published} />Published</label>
    <div className="actions"><button className="btn" disabled={busy}>Save article</button><button type="button" className="btn ghost" onClick={() => setEdit(null)}>Cancel</button></div>{note}
  </form>;
  if (send) return <form className="stack" onSubmit={(e) => { const f = form(e); const who = f.to === 'one' ? f.username!.trim() : ''; if (f.to === 'one' && !who) return; if (!confirm(who ? `Email this article to ${who}?` : 'Email this article to everyone who agreed to receive news?')) return; run(async () => { const r = await api(`admin/news/${send.id}/send`, 'POST', { subject: f.subject, username: who }); return `Sent: ${r.sent}. Already had it: ${r.already}.${r.left ? ` ${r.left} left: the free plan is limited per day, press Send again tomorrow.` : ''}`; }); }}>
    <h1>Email: {send.title}</h1>
    <label>Subject<input name="subject" defaultValue={send.title} required maxLength={150} /></label>
    <label>Send to<select name="to"><option value="all">Everyone who agreed to emails</option><option value="one">One user</option></select></label>
    <label>Username (for one user)<input name="username" /></label>
    <div className="actions"><button className="btn" disabled={busy}>Send email</button><button type="button" className="btn ghost" onClick={() => setSend(null)}>Back</button></div>{note}
  </form>;
  return <><h1>News</h1><button className="btn" onClick={() => setEdit({})}>New article</button>{note}
    {data && !data.length && <Empty title="No articles yet" />}
    <ul className="rows">{data?.map((n) => <li key={n.id}><span>{n.title} <small>{n.published ? date(n.publishedAt) : 'draft'}</small></span><span>{n.published && <button className="link" onClick={() => setSend(n)}>Email it</button>} <button className="link" onClick={() => setEdit(n)}>Edit</button> <button className="link" onClick={() => confirm(`Delete: ${n.title}?`) && run(async () => { await api(`admin/news/${n.id}`, 'DELETE'); await reload(); })}>Delete</button></span></li>)}</ul></>;
}
export function Tickets() {
  const { data, reload } = useLoad<Ticket[]>('admin/tickets');
  const { run, note } = useAction();
  return <><h1>Support requests</h1>{note}{data && !data.length && <Empty title="No tickets" />}
    {data?.map((t) => <details key={t.id}><summary>{t.subject} ({t.category}, {t.status})</summary><p><small>{t.email}, {date(t.createdAt)}{!t.userId && ' (guest)'}</small></p>
      {t.messages.map((m, i) => <p key={i} className="prose"><strong>{m.from === 'staff' ? 'Support' : 'User'}:</strong> {m.body}</p>)}
      <form className="stack" onSubmit={(e) => { const el = e.currentTarget; const f = form(e); run(async () => { const r = await api(`tickets/${t.id}`, 'POST', f); el.reset(); await reload(); return r.emailed ? `Sent to ${t.email} from the support address.` : f.body ? 'Saved, but no email was sent: email is not set up.' : 'Saved.'; }); }}>
        <label>Reply<textarea name="body" rows={3} /></label><label>Status<select name="status" defaultValue="answered"><option value="open">open</option><option value="answered">answered</option><option value="closed">closed</option></select></label><button className="btn small">Respond</button></form></details>)}</>;
}
export function Audit() {
  const { data } = useLoad<any>('admin/analytics');
  return <><h1>Audit log</h1><div className="scroll"><table><thead><tr><th>Time</th><th>Who</th><th>Action</th><th>Target</th></tr></thead><tbody>{data?.audit.map((a: any) => <tr key={a.id}><td>{new Date(a.at).toLocaleString('en-US')}</td><td>{a.actor}</td><td>{a.action}</td><td>{a.target}</td></tr>)}</tbody></table></div></>;
}

export function SiteText() {
  const { data, error, reload } = useLoad<Record<string, string>>('admin/content');
  const { run, note, busy } = useAction();
  if (!data) return <p>{error || 'Loading…'}</p>;
  const values = withDefaults(data);
  return <form className="stack" onSubmit={(e) => { const f = form(e); run(async () => { await api('admin/content', 'PUT', f); await reload(); return 'Saved. The website shows the new text now.'; }); }}>
    <h1>Site text</h1><p>Empty a field and save to get the original text back.</p>
    {Object.entries(CONTENT).map(([k, [label]]) => <label key={k}>{label}<textarea name={k} rows={k === 'support.faq' ? 14 : values[k as keyof typeof values].length > 70 ? 3 : 1} defaultValue={values[k as keyof typeof values]} /></label>)}
    <button className="btn" disabled={busy}>Save all text</button>{note}
  </form>;
}
export function Setup() {
  const { data, error } = useLoad<any>('admin/setup');
  const { run, note, busy } = useAction();
  if (!data) return <p>{error || 'Loading…'}</p>;
  return <><h1>Setup</h1><ul className="rows">{[['Email sending', data.mail], ['File storage', data.storage], ['Game launch key', data.launchKey]].map(([l, ok]) => <li key={l as string}><span>{l}</span><span>{ok ? 'Connected' : 'Not set up'}</span></li>)}</ul>
    <p>Run this once after file storage is connected, so the browser may upload files.</p>
    <button className="btn" disabled={busy || !data.storage} onClick={() => run(async () => { await api('admin/setup/storage', 'POST'); return 'Uploads are allowed from this website.'; })}>Allow uploads</button>{note}</>;
}
