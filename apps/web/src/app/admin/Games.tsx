'use client';
import { useState } from 'react';
import { api, form, uploadImage, useAction } from '@/lib/client';
import { useLoad } from './Panels';
import { Empty } from '@/components/Shared';
import { PLATFORMS, PLATFORM_LABEL, GENRES, STATUS_LABEL, VISIBILITY_LABEL, mediaUrl, type Game, type Version } from '@/lib/types';

export default function Games({ admin }: { admin: boolean }) {
  const { data, error, reload } = useLoad<Game[]>('manage/games');
  const [open, setOpen] = useState<Game | 'new' | null>(null);
  if (open) return <Editor key={open === 'new' ? 'new' : open.id} admin={admin} game={open === 'new' ? null : open} onSaved={(g) => { setOpen(g); reload(); }} onClose={() => { setOpen(null); reload(); }} />;
  return <><h1>Games</h1><button className="btn" onClick={() => setOpen('new')}>New game</button>{error && <p className="note err">{error}</p>}
    {data && !data.length && <Empty title="No projects yet">Create the first one with the New game button.</Empty>}
    <ul className="rows">{data?.map((g) => <li key={g.id}><span>{g.title} <small>{STATUS_LABEL[g.status]}, {g.published ? 'published' : 'hidden'}, {VISIBILITY_LABEL[g.visibility ?? 'everyone']}, {g.currentVersion || 'no build'}</small></span><button className="link" onClick={() => setOpen(g)}>Edit</button></li>)}</ul></>;
}
const AREAS: [keyof Game, string, number][] = [['description', 'Full description', 8], ['reqMin', 'Minimum requirements', 5], ['reqRec', 'Recommended requirements', 5]];
function Editor({ game, admin, onSaved, onClose }: { game: Game | null; admin: boolean; onSaved: (g: Game) => void; onClose: () => void }) {
  const { run, note, busy } = useAction();
  const [cover, setCover] = useState(game?.cover ?? '');
  const [hero, setHero] = useState(game?.hero ?? '');
  const [video, setVideo] = useState(game?.video ?? '');
  const [shots, setShots] = useState(game?.screenshots ?? []);
  const pick = (files: FileList | null, done: (paths: string[]) => void) => files?.length && run(async () => { const paths = []; for (const f of files) paths.push(await uploadImage(f, 'game', game!.id)); done(paths); return 'Uploaded. Save the game to keep it.'; });
  return <>
    <button className="link" onClick={onClose}>Back to list</button>
    <h1>{game?.title ?? 'New game'}</h1>
    <form className="stack" onSubmit={(e) => { const f = form(e); run(async () => { const g = await api<Game>(game ? `manage/games/${game.id}` : 'manage/games', game ? 'PUT' : 'POST', { ...f, platforms: PLATFORMS.filter((p) => f[`platform_${p}`] === 'on'), cover, hero, video, screenshots: shots, published: f.published === 'on', featured: f.featured === 'on' }); onSaved(g); return 'Game saved.'; }); }}>
      <label>Name<input name="title" defaultValue={game?.title} required minLength={2} /></label>
      <label>Short tagline<input name="tagline" defaultValue={game?.tagline} /></label>
      <label>Genre<select name="genre" defaultValue={game?.genre ?? GENRES[0]}>{GENRES.map((g) => <option key={g}>{g}</option>)}</select></label>
      <label>Status<select name="status" defaultValue={game?.status ?? 'in_development'}>{Object.entries(STATUS_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
      <fieldset><legend>Platforms</legend>{PLATFORMS.map((p) => <label key={p} className="check"><input type="checkbox" name={`platform_${p}`} defaultChecked={game ? game.platforms?.includes(p) : p === 'windows'} />{PLATFORM_LABEL[p]}</label>)}</fieldset>
      <label>Release date<input type="date" name="releaseDate" defaultValue={game?.releaseDate} /></label>
      <label>Developer<input name="developer" defaultValue={game?.developer ?? 'AXION STUDIOS'} required /></label>
      <label>Gameplay trailer (YouTube link)<input name="trailer" type="url" defaultValue={game?.trailer} /></label>
      {AREAS.map(([k, l, r]) => <label key={k}>{l}<textarea name={k} rows={r} defaultValue={game?.[k] as string} /></label>)}
      {game ? <>
        <label>Cover (portrait, 3:4)<input type="file" accept="image/*" onChange={(e) => pick(e.target.files, (p) => setCover(p[0]!))} /></label>{cover && <img className="preview" src={mediaUrl(cover)} alt="" />}
        <label>Background (landscape)<input type="file" accept="image/*" onChange={(e) => pick(e.target.files, (p) => setHero(p[0]!))} /></label>{hero && <img className="preview" src={mediaUrl(hero)} alt="" />}
        <label>Video (MP4 or WEBM, up to 200 MB)<input type="file" accept="video/mp4,video/webm" onChange={(e) => pick(e.target.files, (p) => setVideo(p[0]!))} /></label>{video && <><video className="preview" src={mediaUrl(video)} controls /><button type="button" className="link" onClick={() => setVideo('')}>Remove video</button></>}
        <label>Screenshots<input type="file" accept="image/*" multiple onChange={(e) => pick(e.target.files, (p) => setShots((s) => [...s, ...p].slice(0, 12)))} /></label>
        <div className="shots">{shots.map((s) => <button type="button" key={s} title="Remove" onClick={() => setShots(shots.filter((x) => x !== s))}><img src={mediaUrl(s)} alt="Remove" /></button>)}</div>
      </> : <p>You can upload images and builds after the first save.</p>}
      <label className="check"><input type="checkbox" name="published" defaultChecked={game?.published} />Visible on the website</label>
      {admin && <label>Who can see and download it<select name="visibility" defaultValue={game?.visibility ?? 'everyone'}>{Object.entries(VISIBILITY_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>}
      {admin && <label>People (usernames, comma separated; used with &quot;Only the people listed&quot;)<input name="viewers" defaultValue={game?.viewers?.join(', ')} /></label>}
      {admin && <label>AXION rating, 0 to 5 (your studio&apos;s own score, 0 hides it)<input type="number" name="studioRating" min="0" max="5" step="0.1" defaultValue={game?.studioRating ?? 0} /></label>}
      {admin && <label className="check"><input type="checkbox" name="featured" defaultChecked={game?.featured} />Featured game</label>}
      <button className="btn" disabled={busy}>Save game</button>{note}
    </form>
    {game && <Builds game={game} />}
    {game && admin && <>
      <h2>Project members</h2>
      <form className="filters" onSubmit={(e) => { const f = form(e); run(async () => { await api(`manage/games/${game.id}/members`, 'POST', f); return 'Member added.'; }); }}><input name="username" placeholder="Username" required /><button className="btn small">Add to project</button></form>
      <h2>Delete</h2><button className="btn ghost" onClick={() => confirm(`Permanently delete this game and all its files: ${game.title}?`) && run(async () => { await api(`manage/games/${game.id}`, 'DELETE'); onClose(); })}>Delete game permanently</button>
    </>}
  </>;
}
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
function Builds({ game }: { game: Game }) {
  const { data, reload } = useLoad<Version[]>(`manage/games/${game.id}/versions`);
  const { run, note, busy } = useAction();
  const [files, setFiles] = useState<{ path: string; file: File }[]>([]);
  const [progress, setProgress] = useState('');
  const [platform, setPlatform] = useState<'windows' | 'mac'>('windows');
  const runnable = (p: string) => platform === 'mac' ? /\.app\/Contents\/MacOS\/[^/]+$/.test(p) : p.toLowerCase().endsWith('.exe');
  return <>
    <h2>Versions and game files</h2>
    <ul className="rows">{data?.map((v) => <li key={v.id}><span>{v.version} <small>{PLATFORM_LABEL[v.platform ?? 'windows']}, {v.files.length} files, {v.published ? 'published' : 'draft'}</small></span>{!v.published && <button className="link" onClick={() => run(async () => { await api(`manage/versions/${v.id}/publish`, 'POST'); await reload(); return 'Version published.'; })}>Publish</button>}<button className="link" disabled={busy} onClick={() => confirm(`Permanently delete version ${v.version} (${PLATFORM_LABEL[v.platform ?? 'windows']}) and its files?`) && run(async () => { await api(`manage/versions/${v.id}`, 'DELETE'); await reload(); return 'Version deleted.'; })}>Delete</button></li>)}</ul>
    <form className="stack" onSubmit={(e) => { const f = form(e); run(async () => {
      const list = [];
      for (const [i, x] of files.entries()) { setProgress(`Checksum ${i + 1}/${files.length}`); list.push({ path: x.path, size: x.file.size, sha256: hex(await crypto.subtle.digest('SHA-256', await x.file.arrayBuffer())) }); }
      const r = await api(`manage/games/${game.id}/versions`, 'POST', { ...f, files: list });
      for (const [i, u] of r.uploads.entries()) { setProgress(`Uploading ${i + 1}/${files.length}: ${u.path}`); const res = await fetch(u.url, { method: 'PUT', headers: { 'Content-Type': 'application/octet-stream' }, body: files.find((x) => x.path === u.path)!.file }); if (!res.ok) throw new Error(`Failed: ${u.path}. Use a new version number and upload again.`); }
      setProgress(''); await reload(); return 'Uploaded. Press Publish to release it.';
    }); }}>
      <label>Version<input name="version" placeholder="1.0.0" pattern="\d+\.\d+\.\d+" required /></label>
      <label>Platform<select name="platform" value={platform} onChange={(e) => setPlatform(e.target.value as 'windows' | 'mac')}><option value="windows">Windows</option><option value="mac">macOS</option></select></label>
      {platform === 'mac' && <p><small>Choose the folder that contains your .app, not the .app itself.</small></p>}
      <label>Game folder<input type="file" multiple ref={(el) => { el?.setAttribute('webkitdirectory', ''); }} onChange={(e) => setFiles([...(e.target.files ?? [])].filter((file) => file.name !== '.DS_Store').map((file) => ({ file, path: file.webkitRelativePath.split('/').slice(1).join('/') || file.name })))} /></label>
      <label>Executable<select name="entry" required>{files.filter((f) => runnable(f.path)).map((f) => <option key={f.path}>{f.path}</option>)}</select></label>
      <label>Changelog<textarea name="changelog" rows={5} required /></label>
      <button className="btn" disabled={busy || !files.length}>Upload version</button>{progress && <p role="status">{progress}</p>}{note}
    </form>
  </>;
}
