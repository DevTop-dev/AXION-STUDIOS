'use client';
import { useCallback, useEffect, useState } from 'react';
import { api, form, uploadImage, useAction, useSession } from '@/lib/client';
import { date, Empty } from '@/components/Shared';
import { isAdmin, KIND_LABEL, ROLE_LABEL, type News, type Ticket, type User } from '@/lib/types';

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
  const { data, error, reload } = useLoad<User[]>(`admin/users?q=${encodeURIComponent(q)}`);
  const { run, note } = useAction();
  const { user: me } = useSession();
  const patch = (id: string, body: object) => run(async () => { await api(`admin/users/${id}`, 'PATCH', body); await reload(); return 'Saved.'; });
  return <>
    <h1>Users</h1>
    <input type="search" placeholder="Search by name or email" value={q} onChange={(e) => setQ(e.target.value)} />{note}{error && <p className="note err">{error}</p>}
    <div className="scroll"><table><thead><tr><th>User</th><th>Role</th><th>Position</th><th>Featured</th><th>Status</th></tr></thead><tbody>
      {data?.map((u) => <tr key={u.id}><td><strong>{u.username}</strong><br /><small>{u.email}, {date(u.createdAt)}</small></td>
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
  return <><h1>News</h1><button className="btn" onClick={() => setEdit({})}>New article</button>{note}
    {data && !data.length && <Empty title="No articles yet" />}
    <ul className="rows">{data?.map((n) => <li key={n.id}><span>{n.title} <small>{n.published ? date(n.publishedAt) : 'draft'}</small></span><span><button className="link" onClick={() => setEdit(n)}>Edit</button> <button className="link" onClick={() => confirm(`Delete: ${n.title}?`) && run(async () => { await api(`admin/news/${n.id}`, 'DELETE'); await reload(); })}>Delete</button></span></li>)}</ul></>;
}
export function Tickets() {
  const { data, reload } = useLoad<Ticket[]>('admin/tickets');
  const { run, note } = useAction();
  return <><h1>Tickets</h1>{note}{data && !data.length && <Empty title="No tickets" />}
    {data?.map((t) => <details key={t.id}><summary>{t.subject} ({t.category}, {t.status})</summary><p><small>{t.email}, {date(t.createdAt)}{!t.userId && ' (guest: reply by email)'}</small></p>
      {t.messages.map((m, i) => <p key={i} className="prose"><strong>{m.from === 'staff' ? 'Support' : 'User'}:</strong> {m.body}</p>)}
      <form className="stack" onSubmit={(e) => { const el = e.currentTarget; const f = form(e); run(async () => { await api(`tickets/${t.id}`, 'POST', f); el.reset(); await reload(); return 'Saved.'; }); }}>
        <label>Reply<textarea name="body" rows={3} /></label><label>Status<select name="status" defaultValue="answered"><option value="open">open</option><option value="answered">answered</option><option value="closed">closed</option></select></label><button className="btn small">Save</button></form></details>)}</>;
}
export function Audit() {
  const { data } = useLoad<any>('admin/analytics');
  return <><h1>Audit log</h1><div className="scroll"><table><thead><tr><th>Time</th><th>Who</th><th>Action</th><th>Target</th></tr></thead><tbody>{data?.audit.map((a: any) => <tr key={a.id}><td>{new Date(a.at).toLocaleString('en-US')}</td><td>{a.actor}</td><td>{a.action}</td><td>{a.target}</td></tr>)}</tbody></table></div></>;
}
