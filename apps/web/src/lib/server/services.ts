// All business rules and permission checks live here. Client-side checks are only for display.
import { randomUUID, randomBytes, createPrivateKey, sign } from 'node:crypto';
import type { Store, Blobs } from './store.ts';
import { welcome, mailReply, accountMail } from './comms.ts';
import { mailReady } from './mail.ts';
import { PLATFORMS, isAdmin, type User, type Game, type Version, type News, type Ticket, type Role, type BuildFile, type Platform, type World } from '../../../../../packages/shared/src/index.ts';

export class ApiError extends Error { status: number; constructor(status: number, msg: string) { super(msg); this.status = status; } }
export type Identity = { uid: string; email: string; verified: boolean; authTime: number; codeRequired: boolean };
export type Ctx = { store: Store; blobs: Blobs; me: User | null; identity: Identity | null };

const fail = (s: number, m: string): never => { throw new ApiError(s, m); };
export const str = (v: unknown, name: string, max = 200, min = 0) => {
  if (v === undefined || v === null) v = '';
  if (typeof v !== 'string') fail(400, `Invalid field: ${name}`);
  const s = (v as string).trim();
  if (s.length < min) fail(400, `Required or too short: ${name}`);
  if (s.length > max) fail(400, `Too long: ${name}`);
  return s;
};
const oneOf = <T extends string>(v: unknown, list: readonly T[], name: string): T => (list.includes(v as T) ? (v as T) : fail(400, `Invalid value: ${name}`));

export function requireUser(c: Ctx): User {
  if (!c.me) fail(401, 'Please sign in.');
  if (c.identity?.codeRequired) fail(403, 'Enter the login code we emailed you.');
  if (c.me!.suspended) fail(403, 'Your account is suspended.');
  return c.me!;
}
export function requireVerified(c: Ctx) { const u = requireUser(c); if (!c.identity?.verified) fail(403, 'Verify your email address first.'); return u; }
export function requireRole(c: Ctx, ...roles: Role[]) { const u = requireVerified(c); if (!roles.includes(u.role) && !(u.role === 'owner' && roles.includes('admin'))) fail(403, 'You do not have permission for this.'); return u; }

const slugify = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
const audit = (c: Ctx, action: string, target: string) => c.store.set('audit', randomUUID(), { at: Date.now(), actor: c.me?.username ?? '', actorId: c.me?.id ?? '', action, target });

/* ---------- account ---------- */
export async function register(c: Ctx, username: unknown, newsletter: unknown = false) {
  if (!c.identity) fail(401, 'Please sign in.');
  const { uid, email } = c.identity!;
  const existing = await c.store.get<User>('users', uid);
  if (existing) return existing;
  const name = str(username, 'username', 20, 3);
  if (!/^[A-Za-z0-9_]+$/.test(name)) fail(400, 'Username may contain only letters, numbers and _.');
  await c.store.create('usernames', name.toLowerCase(), { uid }).catch(() => fail(409, 'This username is taken.'));
  const user: Omit<User, 'id'> = { email, username: name, role: 'user', suspended: false, createdAt: Date.now(), newsletter: newsletter === true || newsletter === 'on' };
  await c.store.set('users', uid, user);
  // whoever just created the account does not need a login code for this same session
  await c.store.set('sessions', `${uid}_${c.identity!.authTime}`, { userId: uid, at: Date.now() });
  await welcome({ ...user, id: uid });
  return { ...user, id: uid };
}
export async function updateProfile(c: Ctx, b: any) {
  const u = requireUser(c);
  // deliberate allow-list: role / suspended / featured cannot be written from here
  const patch: Partial<User> = { displayName: str(b.displayName, 'name', 40), bio: str(b.bio, 'bio', 1000) };
  if (b.avatar !== undefined) {
    const a = str(b.avatar, 'profile picture', 300);
    if (a && !a.startsWith(`media/avatars/${u.id}/`)) fail(400, 'Invalid profile picture.');
    patch.avatar = a;
  }
  if (b.newsletter !== undefined) patch.newsletter = !!b.newsletter;
  await c.store.update('users', u.id, patch);
}
export const publicUser = (u: User) => ({ id: u.id, username: u.username, displayName: u.displayName ?? '', avatar: u.avatar ?? '', role: u.role, position: u.position ?? '', bio: u.bio ?? '', featured: !!u.featured });
export async function team(store: Store) {
  const all = [...await store.list<User>('users', { role: 'owner' }), ...await store.list<User>('users', { role: 'admin' }), ...await store.list<User>('users', { role: 'developer' })];
  return all.filter((u) => !u.suspended).sort((a, b) => a.createdAt - b.createdAt).map(publicUser);
}

/* ---------- games ---------- */
/** The one rule for who sees a game. Public pages ask with no user and get only what everyone may see. */
export function canSee(c: Partial<Pick<Ctx, 'me' | 'identity'>>, g: Game): boolean {
  const see = g.visibility ?? 'everyone';
  if (see === 'everyone') return true;
  const u = c.identity?.codeRequired ? null : c.me;
  if (!u || u.suspended) return false;
  if (isAdmin(u.role) || g.members.includes(u.id)) return true;
  if (see === 'users') return true;
  if (see === 'builders') return u.role === 'developer';
  if (see === 'people') return !!g.viewers?.includes(u.username.toLowerCase());
  return false;
}
export async function listGames(c: Pick<Ctx, 'store'> & Partial<Pick<Ctx, 'me' | 'identity'>>) {
  return (await c.store.list<Game>('games', { published: true })).filter((g) => canSee(c, g)).sort((a, b) => b.createdAt - a.createdAt);
}
/** Everything that only some may see, for the signed-in visitor. */
export async function restrictedGames(c: Ctx) {
  requireUser(c);
  return (await listGames(c)).filter((g) => (g.visibility ?? 'everyone') !== 'everyone');
}
export async function restrictedGame(c: Ctx, slug: string) {
  const g = (await restrictedGames(c)).find((x) => x.slug === slug) ?? fail(404, 'Game not found.');
  return { game: g, versions: (await versions(c.store, g.id)).map((v) => ({ ...v, files: [] })), reviews: (await c.store.list<any>('reviews', { gameId: g.id })).sort((a, b) => b.at - a.at) };
}
const viewerNames = (v: unknown) => {
  const list = [...new Set(str(Array.isArray(v) ? v.join(',') : v, 'people', 2000).split(/[\s,;]+/).filter(Boolean).map((s) => s.toLowerCase()))];
  if (list.length > 100 || list.some((n) => !/^[a-z0-9_]{3,20}$/.test(n))) fail(400, 'People: up to 100 usernames, separated by commas.');
  return list;
};
const canManage = (u: User | null, g: Game) => !!u && !u.suspended && (isAdmin(u.role) || (u.role === 'developer' && g.members.includes(u.id)));
export async function manageable(c: Ctx, gameId: string) {
  requireRole(c, 'developer', 'admin');
  const g = await c.store.get<Game>('games', gameId);
  if (!g) fail(404, 'Game not found.');
  if (!canManage(c.me, g!)) fail(403, 'This is not your project.');
  return g!;
}
export async function manageList(c: Ctx) {
  requireRole(c, 'developer', 'admin');
  return (await c.store.list<Game>('games')).filter((g) => canManage(c.me, g)).sort((a, b) => b.createdAt - a.createdAt);
}
const gameMedia = (v: unknown, id: string) => { const p = str(v, 'image', 300); if (p && !p.startsWith(`media/games/${id}/`)) fail(400, 'Invalid image path.'); return p; };
const rate = (v: unknown) => { const n = Number(v || 0); return n >= 0 && n <= 5 ? Math.round(n * 10) / 10 : fail(400, 'Studio rating: 0 to 5.'); };
const platforms = (v: unknown) => { const p = PLATFORMS.filter((x) => Array.isArray(v) && v.includes(x)); return p.length ? p : fail(400, 'Select at least one platform.'); };
export async function saveGame(c: Ctx, id: string | null, b: any) {
  const me = requireRole(c, 'developer', 'admin');
  const old = id ? await manageable(c, id) : null;
  const title = str(b.title, 'title', 80, 2);
  const gid = old?.id ?? randomUUID();
  const trailer = str(b.trailer, 'trailer', 300);
  if (trailer && !/^https:\/\/(www\.)?(youtube\.com\/watch\?v=|youtu\.be\/)[\w-]{11}/.test(trailer)) fail(400, 'The trailer must be a YouTube link.');
  let slug = old?.slug ?? slugify(title);
  if (!old && (!slug || (await c.store.list('games', { slug })).length)) slug = `${slug || 'jatek'}-${gid.slice(0, 6)}`;
  const releaseDate = str(b.releaseDate, 'release date', 10);
  if (releaseDate && !/^\d{4}-\d{2}-\d{2}$/.test(releaseDate)) fail(400, 'Invalid date.');
  const game: Omit<Game, 'id'> = {
    slug, title, tagline: str(b.tagline, 'tagline', 160), description: str(b.description, 'description', 8000),
    genre: str(b.genre, 'genre', 30, 1), status: oneOf(b.status, ['coming_soon', 'available', 'in_development'] as const, 'status'),
    platforms: platforms(b.platforms), releaseDate, developer: str(b.developer, 'developer', 80, 1), trailer,
    reqMin: str(b.reqMin, 'minimum requirements', 1500), reqRec: str(b.reqRec, 'recommended requirements', 1500),
    cover: gameMedia(b.cover, gid), hero: gameMedia(b.hero, gid), video: gameMedia(b.video, gid),
    studioRating: isAdmin(c.me!.role) ? rate(b.studioRating) : old?.studioRating ?? 0,
    screenshots: (Array.isArray(b.screenshots) ? b.screenshots : []).slice(0, 12).map((s: unknown) => gameMedia(s, gid)).filter(Boolean),
    published: !!b.published,
    featured: isAdmin(c.me!.role) ? !!b.featured : old?.featured ?? false,
    // who may see it is the studio's decision, not the project's
    visibility: isAdmin(c.me!.role) && b.visibility !== undefined ? oneOf(b.visibility, ['everyone', 'users', 'builders', 'admins', 'people'] as const, 'visibility') : old?.visibility ?? 'everyone',
    viewers: isAdmin(c.me!.role) && b.viewers !== undefined ? viewerNames(b.viewers) : old?.viewers ?? [],
    members: old?.members ?? [me.id],
    currentVersion: old?.currentVersion ?? '', downloads: old?.downloads ?? 0, ratingSum: old?.ratingSum ?? 0, ratingCount: old?.ratingCount ?? 0,
    createdAt: old?.createdAt ?? Date.now(), updatedAt: Date.now(),
  };
  await c.store.set('games', gid, game);
  await audit(c, old ? 'game.update' : 'game.create', title);
  return { ...game, id: gid };
}
export async function deleteGame(c: Ctx, id: string) {
  requireRole(c, 'admin');
  const g = await manageable(c, id);
  for (const col of ['versions', 'library', 'wishlist', 'reviews']) for (const d of await c.store.list<any>(col, { gameId: id })) await c.store.remove(col, d.id);
  await c.blobs.removePrefix(`builds/${id}/`);
  await c.blobs.removePrefix(`media/games/${id}/`);
  await c.store.remove('games', id);
  await audit(c, 'game.delete', g.title);
}

/* ---------- uploads ---------- */
const IMAGE: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };
const VIDEO: Record<string, string> = { 'video/mp4': 'mp4', 'video/webm': 'webm' };
export async function imageUpload(c: Ctx, b: any) {
  const u = requireUser(c);
  const ext = IMAGE[b.contentType] ?? (b.scope === 'game' ? VIDEO[b.contentType] : undefined) ?? fail(400, 'Only PNG, JPG or WEBP images (and MP4 or WEBM game videos) can be uploaded.');
  let dir: string;
  if (b.scope === 'avatar') dir = `media/avatars/${u.id}`;
  else if (b.scope === 'news') { requireRole(c, 'admin'); dir = 'media/news'; }
  else if (b.scope === 'game') dir = `media/games/${(await manageable(c, str(b.gameId, 'game', 60, 1))).id}`;
  else return fail(400, 'Invalid upload.');
  const path = `${dir}/${randomUUID()}.${ext}`;
  return { path, url: await c.blobs.uploadUrl(path, b.contentType) };
}

/* ---------- versions ---------- */
export function safePath(p: unknown): string {
  const s = str(p, 'file path', 240, 1);
  const bad = s.split('/').some((x) => !x || x === '.' || x === '..' || /[<>:"\\|?*\x00-\x1f]/.test(x) || /[. ]$/.test(x) || /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(x));
  if (bad) fail(400, `File name not allowed: ${s}`);
  return s;
}
const buildPlatform = (v: Pick<Version, 'platform'>): Platform => v.platform ?? 'windows';
const blobPath = (v: Pick<Version, 'gameId' | 'id'>, p: string) => `builds/${v.gameId}/${v.id}/${p}`;
export async function createVersion(c: Ctx, gameId: string, b: any) {
  const g = await manageable(c, gameId);
  const version = str(b.version, 'version', 20, 1);
  if (!/^\d+\.\d+\.\d+$/.test(version)) fail(400, 'Version format: 1.0.0');
  const platform: Platform = b.platform === 'mac' ? 'mac' : 'windows';
  if ((await c.store.list<Version>('versions', { gameId })).some((v) => v.version === version && buildPlatform(v) === platform)) fail(409, 'This version already exists for this platform.');
  if (!Array.isArray(b.files) || !b.files.length || b.files.length > 2000) fail(400, '1-2000 files required.');
  const files: BuildFile[] = b.files.map((f: any) => {
    if (!Number.isSafeInteger(f.size) || f.size < 0) fail(400, 'Invalid file size.');
    if (!/^[a-f0-9]{64}$/.test(f.sha256)) fail(400, 'Invalid checksum.');
    return { path: safePath(f.path), size: f.size, sha256: f.sha256 };
  });
  if (new Set(files.map((f) => f.path.toLowerCase())).size !== files.length) fail(400, 'Duplicate file name.');
  const entry = safePath(b.entry);
  const runnable = platform === 'mac' ? /\.app\/Contents\/MacOS\/[^/]+$/.test(entry) : entry.toLowerCase().endsWith('.exe');
  if (!runnable || !files.some((f) => f.path === entry)) fail(400, platform === 'mac' ? 'The executable must be an uploaded file inside YourGame.app/Contents/MacOS.' : 'The executable must be one of the uploaded .exe files.');
  const v: Version = { id: randomUUID(), gameId: g.id, platform, version, changelog: str(b.changelog, 'changelog', 5000, 1), entry, files, published: false, createdAt: Date.now() };
  await c.store.set('versions', v.id, v);
  await audit(c, 'version.create', `${g.title} ${version}`);
  return { id: v.id, uploads: await Promise.all(files.map(async (f) => ({ path: f.path, url: await c.blobs.uploadUrl(blobPath(v, f.path), 'application/octet-stream') }))) };
}
export async function publishVersion(c: Ctx, versionId: string) {
  const v = await c.store.get<Version>('versions', versionId);
  if (!v) fail(404, 'Version not found.');
  const g = await manageable(c, v!.gameId);
  if (v!.published) fail(409, 'Already published.');
  for (const f of v!.files) {
    const stored = await c.blobs.size(blobPath(v!, f.path));
    if (stored !== f.size) fail(409, `Incomplete upload: ${f.path} (expected ${f.size} bytes, ${stored === null ? 'file not found in storage' : `found ${stored}`})`);
  }
  await c.store.update('versions', v!.id, { published: true, publishedAt: Date.now() });
  await c.store.update('games', g.id, { currentVersion: v!.version, updatedAt: Date.now() });
  const followers = new Set([...await c.store.list<any>('library', { gameId: g.id }), ...await c.store.list<any>('wishlist', { gameId: g.id })].map((x) => x.userId));
  for (const userId of followers) await c.store.set('notifications', `${userId}_${v!.id}`, { userId, gameId: g.id, title: `${g.title}: version ${v!.version} is out`, slug: g.slug, at: Date.now() });
  await audit(c, 'version.publish', `${g.title} ${v!.version}`);
}
export async function deleteVersion(c: Ctx, versionId: string) {
  const v = await c.store.get<Version>('versions', versionId);
  if (!v) fail(404, 'Version not found.');
  const g = await manageable(c, v!.gameId);
  const live = (await versions(c.store, g.id)).find((x) => buildPlatform(x) === buildPlatform(v!));
  if (live?.id === v!.id) fail(409, 'This is the version players download now. Publish a newer one before deleting it.');
  await c.blobs.removePrefix(blobPath(v!, ''));
  await c.store.remove('versions', v!.id);
  await audit(c, 'version.delete', `${g.title} ${v!.version}`);
}
export async function versions(store: Store, gameId: string, all = false) {
  return (await store.list<Version>('versions', { gameId })).filter((v) => all || v.published).sort((a, b) => b.createdAt - a.createdAt);
}

/* ---------- launcher ---------- */
async function playable(c: Ctx, gameId: string, platform?: Platform) {
  const g = await c.store.get<Game>('games', gameId);
  if (!g || !g.published || g.status !== 'available' || !canSee(c, g)) fail(404, 'This game is not available.');
  // newest published build for the asking platform
  const v = (await versions(c.store, gameId)).find((x) => !platform || buildPlatform(x) === platform) ?? fail(404, platform === 'mac' ? 'No macOS version yet.' : 'No downloadable version yet.');
  return { g: g!, v };
}
export async function manifest(c: Ctx, gameId: string, platform: Platform = 'windows') {
  const u = requireVerified(c);
  const { g, v } = await playable(c, gameId, platform);
  const key = `${u.id}_${g.id}`;
  if (!(await c.store.get('library', key))) await c.store.set('library', key, { userId: u.id, gameId: g.id, addedAt: Date.now(), lastPlayedAt: 0 });
  const dl = `${u.id}_${v.id}`; // each user counts once per version
  if (!(await c.store.get('downloads', dl))) {
    await c.store.set('downloads', dl, { userId: u.id, gameId: g.id, title: g.title, version: v.version, at: Date.now() });
    await c.store.increment('games', g.id, { downloads: 1 });
  }
  return { gameId: g.id, version: v.version, entry: v.entry, files: await Promise.all(v.files.map(async (f) => ({ ...f, url: await c.blobs.downloadUrl(blobPath(v, f.path)) }))) };
}
/** Short-lived signed launch ticket (ES256). The game verifies it with the public key. */
export async function launchTicket(c: Ctx, gameId: string, privatePem: string) {
  const u = requireVerified(c);
  const { g } = await playable(c, gameId);
  if (!(await c.store.get('library', `${u.id}_${g.id}`))) fail(403, 'This game is not in your library.');
  await c.store.update('library', `${u.id}_${g.id}`, { lastPlayedAt: Date.now() });
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const data = `${b64({ alg: 'ES256', typ: 'JWT' })}.${b64({ sub: u.id, name: u.username, game: g.slug, iat: now, exp: now + 90 })}`;
  const sig = sign('sha256', Buffer.from(data), { key: createPrivateKey(privatePem), dsaEncoding: 'ieee-p1363' });
  return `${data}.${sig.toString('base64url')}`;
}
export async function myData(c: Ctx) {
  const u = requireUser(c);
  const mine = (col: string) => c.store.list<any>(col, { userId: u.id });
  const games = new Map((await c.store.list<Game>('games')).map((g) => [g.id, g]));
  const withGame = (rows: any[]) => rows.filter((r) => games.has(r.gameId)).map((r) => { const g = games.get(r.gameId)!; return { ...r, game: { id: g.id, title: g.title, slug: g.slug, cover: g.cover } }; });
  return {
    library: withGame(await mine('library')).sort((a, b) => b.lastPlayedAt - a.lastPlayedAt),
    wishlist: withGame(await mine('wishlist')),
    downloads: (await mine('downloads')).sort((a, b) => b.at - a.at),
    notifications: (await mine('notifications')).sort((a, b) => b.at - a.at).slice(0, 20),
    tickets: (await mine('tickets')).sort((a, b) => b.updatedAt - a.updatedAt),
  };
}
export async function toggleWishlist(c: Ctx, gameId: string) {
  const u = requireVerified(c);
  const g = await c.store.get<Game>('games', gameId);
  if (!g?.published || !canSee(c, g)) fail(404, 'Game not found.');
  const key = `${u.id}_${gameId}`;
  if (await c.store.get('wishlist', key)) { await c.store.remove('wishlist', key); return false; }
  await c.store.set('wishlist', key, { userId: u.id, gameId, at: Date.now() });
  return true;
}
export async function review(c: Ctx, gameId: string, b: any) {
  const u = requireVerified(c);
  const key = `${u.id}_${gameId}`;
  const g = await c.store.get<Game>('games', gameId);
  if (!g?.published || !canSee(c, g)) fail(404, 'Game not found.');
  if (!(await c.store.get('library', key))) fail(403, 'You can only review games you have downloaded.');
  const rating = Number(b.rating);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) fail(400, 'Rating must be 1-5.');
  const old = await c.store.get<any>('reviews', key);
  await c.store.set('reviews', key, { userId: u.id, username: u.username, gameId, rating, body: str(b.body, 'text', 1500), at: Date.now() });
  await c.store.increment('games', gameId, { ratingSum: rating - (old?.rating ?? 0), ratingCount: old ? 0 : 1 });
}
export async function removeReview(c: Ctx, id: string) {
  const u = requireUser(c);
  const r = await c.store.get<any>('reviews', id);
  if (!r) fail(404, 'Review not found.');
  if (r.userId !== u.id) requireRole(c, 'admin');
  await c.store.remove('reviews', id);
  await c.store.increment('games', r.gameId, { ratingSum: -r.rating, ratingCount: -1 });
  await audit(c, 'review.delete', id);
}

/* ---------- news ---------- */
export async function listNews(store: Store) {
  return (await store.list<News>('news', { published: true })).sort((a, b) => b.publishedAt - a.publishedAt);
}
export async function saveNews(c: Ctx, id: string | null, b: any) {
  const u = requireRole(c, 'admin');
  const old = id ? await c.store.get<News>('news', id) : null;
  if (id && !old) fail(404, 'Article not found.');
  const title = str(b.title, 'title', 140, 3);
  const nid = old?.id ?? randomUUID();
  const cover = str(b.cover, 'image', 300);
  if (cover && !cover.startsWith('media/news/')) fail(400, 'Invalid image path.');
  const published = !!b.published;
  await c.store.set('news', nid, {
    slug: old?.slug ?? `${slugify(title)}-${nid.slice(0, 6)}`, title, excerpt: str(b.excerpt, 'summary', 300, 1), body: str(b.body, 'text', 30000, 1), cover,
    kind: oneOf(b.kind, ['news', 'announcement', 'update', 'community'] as const, 'type'), gameId: str(b.gameId, 'game', 60),
    published, publishedAt: old?.published ? old.publishedAt : published ? Date.now() : 0, authorId: old?.authorId ?? u.id,
  });
  await audit(c, old ? 'news.update' : 'news.create', title);
}
export async function deleteNews(c: Ctx, id: string) {
  requireRole(c, 'admin');
  await c.store.remove('news', id);
  await audit(c, 'news.delete', id);
}

/* ---------- support ---------- */
export async function createTicket(c: Ctx, b: any) {
  if (c.me?.suspended && b.category !== 'account') fail(403, 'Suspended accounts can only write about account issues.');
  if (b.website) return; // hidden field: only bots fill it in
  const email = (c.identity?.email ?? str(b.email, 'e-mail', 120, 5)).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail(400, 'Invalid email address.');
  const recent = (await c.store.list<Ticket>('tickets', { email })).filter((t) => t.createdAt > Date.now() - 3600_000);
  if (recent.length >= 5) fail(429, 'Too many tickets within one hour.');
  const now = Date.now();
  await c.store.set('tickets', randomUUID(), {
    userId: c.me?.id ?? '', email, category: oneOf(b.category, ['contact', 'bug', 'technical', 'account'] as const, 'category'),
    subject: str(b.subject, 'subject', 120, 3), status: 'open', createdAt: now, updatedAt: now,
    messages: [{ from: 'user', body: str(b.body, 'message', 5000, 10), at: now }],
  });
  // only to addresses that are proven: otherwise the form could be used to mail strangers
  if (c.identity?.verified) await mailReply(email, str(b.subject, 'subject', 120), 'We received your message and will answer as soon as we can.').catch((e) => console.error(e));
}
export async function replyTicket(c: Ctx, id: string, b: any) {
  const u = requireUser(c);
  const t = await c.store.get<Ticket>('tickets', id);
  if (!t) fail(404, 'Ticket not found.');
  const staff = isAdmin(u.role) && !!c.identity?.verified;
  if (!staff && t!.userId !== u.id) fail(403, 'This is not your ticket.');
  const messages = [...t!.messages];
  const body = str(b.body, 'message', 5000);
  if (body) messages.push({ from: staff ? 'staff' : 'user', body, at: Date.now() });
  if (messages.length > 100) fail(400, 'This ticket is full, open a new one.');
  const status = staff && b.status ? oneOf(b.status, ['open', 'answered', 'closed'] as const, 'status') : staff ? 'answered' : 'open';
  await c.store.update('tickets', id, { messages, status, updatedAt: Date.now() });
  if (!staff) return;
  await audit(c, 'ticket.reply', t!.subject);
  return { emailed: await mailReply(t!.email, t!.subject, body) };
}

/* ---------- admin ---------- */
/** The sign-in accounts (Firebase Auth), passed in by the API route. */
export type Accounts = {
  verified: (ids: string[]) => Promise<Set<string>>;
  create: (email: string, password: string) => Promise<string>;
  markVerified: (uid: string) => Promise<void>;
  verifyLink: (email: string) => Promise<string>;
  passwordLink: (email: string) => Promise<string>;
};
export async function adminUsers(c: Ctx, q: string, accounts: Accounts) {
  requireRole(c, 'admin');
  const s = q.toLowerCase();
  const list = (await c.store.list<User>('users')).filter((u) => !s || u.username.toLowerCase().includes(s) || u.email.toLowerCase().includes(s)).sort((a, b) => b.createdAt - a.createdAt).slice(0, 200);
  const ok = await accounts.verified(list.map((u) => u.id));
  return list.map((u) => ({ ...u, verified: ok.has(u.id) }));
}
// the owner address can only be handled by the owner: a verified account with it becomes owner
const ownerOnly = (me: User, email: string, role: Role = 'user') => {
  const owner = process.env.OWNER_EMAIL?.toLowerCase();
  if (me.role !== 'owner' && (email.toLowerCase() === owner || role === 'owner' || (role === 'admin' && me.email !== email))) fail(403, 'Only the owner can do this for that account.');
};
/** An administrator adds somebody: the account starts out verified. */
export async function adminCreateUser(c: Ctx, b: any, accounts: Accounts) {
  const me = requireRole(c, 'admin');
  const email = str(b.email, 'email', 200, 5).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail(400, 'Invalid email address.');
  ownerOnly(me, email);
  const name = str(b.username, 'username', 20, 3);
  if (!/^[A-Za-z0-9_]+$/.test(name)) fail(400, 'Username may contain only letters, numbers and _.');
  const password = typeof b.password === 'string' ? b.password : '';
  if (password && (password.length < 8 || password.length > 100)) fail(400, 'The password needs at least 8 characters.');
  if (!password && !mailReady()) fail(503, 'Email is not set up, so type a password for this user.');
  const key = name.toLowerCase();
  await c.store.create('usernames', key, { uid: '' }).catch(() => fail(409, 'This username is taken.'));
  let uid: string;
  try {
    uid = await accounts.create(email, password || randomUUID());
  } catch (e: any) {
    await c.store.remove('usernames', key);
    if (e?.code === 'auth/email-already-exists') fail(409, 'An account with this email already exists.');
    throw e;
  }
  await c.store.set('usernames', key, { uid });
  await c.store.set('users', uid, { email, username: name, role: 'user', suspended: false, createdAt: Date.now(), newsletter: false });
  await audit(c, 'user.create', name);
  let emailed = false;
  if (!password) emailed = await accountMail(email, 'Your AXION account is ready', `Hi ${name},\n\nan AXION account has been created for you. Choose your password to sign in.`, { label: 'Set password', url: await accounts.passwordLink(email) }).catch((e) => { console.error(e); return false; });
  return { id: uid, emailed, needsPassword: !password };
}
export async function adminVerification(c: Ctx, id: string, action: 'mark' | 'send', accounts: Accounts) {
  const me = requireRole(c, 'admin');
  const u = (await c.store.get<User>('users', id)) ?? fail(404, 'User not found.');
  ownerOnly(me, u.email, u.role);
  if ((await accounts.verified([id])).has(id)) fail(400, 'This email is already verified.');
  if (action === 'mark') await accounts.markVerified(id);
  else {
    if (!mailReady()) fail(503, 'Email is not configured yet.');
    const old = await c.store.get<any>('verifymails', id);
    if (old && Date.now() - old.at < 60_000) fail(429, 'Wait a minute before sending another email.');
    await accountMail(u.email, 'Verify your email address', 'Confirm that this address is yours to unlock downloads and reviews.', { label: 'Verify email', url: await accounts.verifyLink(u.email) });
    await c.store.set('verifymails', id, { at: Date.now() });
  }
  await audit(c, `user.verify.${action}`, u.username);
}
export async function adminUpdateUser(c: Ctx, id: string, b: any) {
  const me = requireRole(c, 'admin');
  const u = await c.store.get<User>('users', id);
  if (!u) fail(404, 'User not found.');
  // the owner account can only be edited by an owner; only owners hand out admin or owner rights
  if (u!.role === 'owner' && me.role !== 'owner') fail(403, 'Only the owner can change the owner account.');
  const patch: Partial<User> = {};
  if (b.role !== undefined) {
    patch.role = oneOf(b.role, ['user', 'developer', 'admin', 'owner'] as const, 'role');
    if (patch.role !== u!.role && me.role !== 'owner' && [patch.role, u!.role].some(isAdmin)) fail(403, 'Only the owner can grant or remove administrator rights.');
  }
  if (b.suspended !== undefined) patch.suspended = !!b.suspended;
  if (b.featured !== undefined) patch.featured = !!b.featured;
  if (b.position !== undefined) patch.position = str(b.position, 'position', 60);
  if (id === me.id && ((patch.role && patch.role !== me.role) || patch.suspended)) fail(400, 'You cannot change your own role or suspend yourself.');
  await c.store.update('users', id, patch);
  await audit(c, 'user.update', `${u!.username} ${JSON.stringify(patch)}`);
}
export async function assignMember(c: Ctx, gameId: string, username: unknown, remove: boolean) {
  requireRole(c, 'admin');
  const g = await manageable(c, gameId);
  const ref = await c.store.get<any>('usernames', str(username, 'username', 20, 3).toLowerCase());
  if (!ref) fail(404, 'User not found.');
  const members = g.members.filter((m) => m !== ref.uid);
  if (!remove) members.push(ref.uid);
  await c.store.update('games', gameId, { members });
  await audit(c, remove ? 'game.member.remove' : 'game.member.add', `${g.title}: ${username}`);
}
export async function stats(store: Store) {
  const games = await listGames({ store });
  return { users: (await store.list('users')).length, games: games.length, downloads: games.reduce((n, g) => n + g.downloads, 0), team: (await team(store)).length };
}
export async function analytics(c: Ctx) {
  requireRole(c, 'admin');
  const downloads = await c.store.list<any>('downloads');
  const byDay: Record<string, number> = {};
  for (let i = 29; i >= 0; i--) byDay[new Date(Date.now() - i * 864e5).toISOString().slice(0, 10)] = 0;
  for (const d of downloads) { const k = new Date(d.at).toISOString().slice(0, 10); if (k in byDay) byDay[k]!++; }
  const library = await c.store.list<any>('library');
  return {
    ...(await stats(c.store)),
    openTickets: (await c.store.list('tickets', { status: 'open' })).length,
    active7d: new Set(library.filter((l) => l.lastPlayedAt > Date.now() - 7 * 864e5).map((l) => l.userId)).size,
    byDay, byGame: (await c.store.list<Game>('games')).map((g) => ({ title: g.title, downloads: g.downloads })).sort((a, b) => b.downloads - a.downloads),
    activity: [...downloads.map((d) => ({ at: d.at, text: `download: ${d.title} ${d.version}` })), ...library.filter((l) => l.lastPlayedAt).map((l) => ({ at: l.lastPlayedAt, text: 'game launch' }))].sort((a, b) => b.at - a.at).slice(0, 30),
    audit: (await c.store.list<any>('audit')).sort((a, b) => b.at - a.at).slice(0, 100),
  };
}

/* ---------- worlds made in AXION Builder ---------- */
// Sent without an account, so they are small, counted and checked.
const WORLD_CODE = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export async function saveWorld(c: Ctx, b: any) {
  const name = str(b.name, 'name', 60, 1);
  const author = str(b.author, 'your name', 40, 1);
  const data = str(b.data, 'world', 600_000, 2);
  let world: any;
  try { world = JSON.parse(data); } catch { fail(400, 'This is not a world.'); }
  if (!Array.isArray(world?.pieces) || world.pieces.length < 1 || world.pieces.length > 8000 || !world.pieces.every((p: any) => Array.isArray(p) && typeof p[0] === 'string' && p.length >= 5)) fail(400, 'This is not a world.');
  const hour = `worlds_${Math.floor(Date.now() / 3600_000)}`;
  const count = await c.store.get<any>('limits', hour);
  if ((count?.n ?? 0) >= 60) fail(429, 'Too many worlds were sent this hour. Try again later.');
  await c.store.set('limits', hour, { n: (count?.n ?? 0) + 1 });
  for (let i = 0; i < 5; i++) {
    const id = [...randomBytes(8)].map((x) => WORLD_CODE[x % 32]).join('');
    if (await c.store.get('worlds', id)) continue;
    await c.store.set('worlds', id, { name, author, data, pieces: world.pieces.length, createdAt: Date.now() });
    return { code: id };
  }
  return fail(500, 'Try again.');
}
export async function getWorld(store: Store, code: string): Promise<World | null> {
  return /^[A-Z2-9]{8}$/.test(code) ? await store.get<World>('worlds', code) : null;
}
