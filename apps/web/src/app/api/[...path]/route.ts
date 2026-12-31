import { NextResponse, type NextRequest } from 'next/server';
import { backend, isConfigured, isMemory } from '@/lib/server/context';
import { adminAuth } from '@/lib/server/firebase';
import { memoryFiles } from '@/lib/server/memory';
import * as S from '@/lib/server/services';
import * as M from '@/lib/server/comms';
import { mailReady, outbox, siteUrl } from '@/lib/server/mail';
import { setCors, storageReady } from '@/lib/server/s3';
import { mediaUrl, type User } from '@/lib/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function context(req: NextRequest): Promise<S.Ctx> {
  const { store, blobs } = backend();
  const token = req.headers.get('authorization')?.match(/^Bearer (.+)$/)?.[1];
  if (!token) return { store, blobs, me: null, identity: null };
  const t = await adminAuth().verifyIdToken(token, true).catch(() => { throw new S.ApiError(401, 'Session expired, please sign in again.'); });
  let me = await store.get<User>('users', t.uid);
  // password sign-ins need the emailed code once per session; Google already checks the person
  const codeRequired = !!me && mailReady() && t.firebase.sign_in_provider === 'password' && !(await store.get('sessions', M.sessionId(t.uid, t.auth_time)));
  const verified = !!t.email_verified;
  // the studio's own address becomes the owner, but only after proving it receives mail there
  const owner = process.env.OWNER_EMAIL?.toLowerCase();
  if (me && owner && verified && !codeRequired && me.role !== 'owner' && t.email?.toLowerCase() === owner) {
    await store.update('users', me.id, { role: 'owner' }); me = { ...me, role: 'owner' };
  }
  return { store, blobs, identity: { uid: t.uid, email: t.email ?? '', verified, authTime: t.auth_time, codeRequired }, me };
}

const accounts: S.Accounts = {
  async verified(ids) {
    const out = new Set<string>();
    for (let i = 0; i < ids.length; i += 100) {
      const { users } = await adminAuth().getUsers(ids.slice(i, i + 100).map((uid) => ({ uid })));
      for (const u of users) if (u.emailVerified) out.add(u.uid);
    }
    return out;
  },
  create: async (email, password) => (await adminAuth().createUser({ email, password, emailVerified: true })).uid,
  markVerified: async (uid) => { await adminAuth().updateUser(uid, { emailVerified: true }); },
  verifyLink: (email) => adminAuth().generateEmailVerificationLink(email),
  passwordLink: (email) => adminAuth().generatePasswordResetLink(email),
};

type H = (c: S.Ctx, p: string[], body: any, q: URLSearchParams) => Promise<unknown>;
const routes: [string, RegExp, H][] = [
  ['GET', /^me$/, async (c) => ({ user: c.me, verified: !!c.identity?.verified, codeRequired: !!c.identity?.codeRequired, mail: mailReady() })],
  ['POST', /^me$/, (c, _, b) => S.register(c, b.username, b.newsletter)],
  ['PATCH', /^me$/, (c, _, b) => S.updateProfile(c, b)],
  ['POST', /^auth\/code$/, (c) => M.sendLoginCode(c)],
  ['POST', /^auth\/code\/verify$/, (c, _, b) => M.verifyLoginCode(c, b.code)],
  ['POST', /^auth\/verify-email$/, (c) => M.sendVerification(c, (email) => adminAuth().generateEmailVerificationLink(email))],
  ['POST', /^unsubscribe$/, (c, _, b) => M.unsubscribe(c, b)],
  ['POST', /^admin\/news\/([\w-]+)\/send$/, (c, [id], b) => M.sendNews(c, id!, b)],
  ['GET', /^admin\/content$/, async (c) => { S.requireRole(c, 'admin'); return (await c.store.get('content', 'site')) ?? {}; }],
  ['PUT', /^admin\/content$/, (c, _, b) => M.saveContent(c, b)],
  ['GET', /^admin\/setup$/, async (c) => { S.requireRole(c, 'admin'); return { mail: mailReady(), storage: isMemory() || storageReady(), launchKey: !!process.env.LAUNCH_PRIVATE_KEY }; }],
  ['POST', /^admin\/setup\/storage$/, async (c) => { S.requireRole(c, 'admin'); if (!storageReady()) throw new S.ApiError(503, 'File storage is not configured yet.'); await setCors(siteUrl()); }],
  ['GET', /^games\/restricted$/, (c) => S.restrictedGames(c)],
  ['GET', /^games\/restricted\/([\w-]+)$/, (c, [slug]) => S.restrictedGame(c, slug!)],
  ['POST', /^worlds$/, (c, _, b) => S.saveWorld(c, b)],
  ['GET', /^worlds\/([A-Z2-9]{8})$/, async (c, [code]) => { const w = await S.getWorld(c.store, code!); if (!w) throw new S.ApiError(404, 'No world has this code.'); return w; }],
  ['GET', /^me\/data$/, (c) => S.myData(c)],
  ['POST', /^uploads$/, (c, _, b) => S.imageUpload(c, b)],
  ['POST', /^wishlist\/([\w-]+)$/, async (c, [id]) => ({ added: await S.toggleWishlist(c, id!) })],
  ['POST', /^reviews\/([\w-]+)$/, (c, [id], b) => S.review(c, id!, b)],
  ['DELETE', /^reviews\/([\w-]+)$/, (c, [id]) => S.removeReview(c, id!)],
  ['POST', /^tickets$/, (c, _, b) => S.createTicket(c, b)],
  ['POST', /^tickets\/([\w-]+)$/, (c, [id], b) => S.replyTicket(c, id!, b)],

  ['GET', /^manage\/games$/, (c) => S.manageList(c)],
  ['POST', /^manage\/games$/, (c, _, b) => S.saveGame(c, null, b)],
  ['PUT', /^manage\/games\/([\w-]+)$/, (c, [id], b) => S.saveGame(c, id!, b)],
  ['DELETE', /^manage\/games\/([\w-]+)$/, (c, [id]) => S.deleteGame(c, id!)],
  ['POST', /^manage\/games\/([\w-]+)\/members$/, (c, [id], b) => S.assignMember(c, id!, b.username, !!b.remove)],
  ['GET', /^manage\/games\/([\w-]+)\/versions$/, async (c, [id]) => { await S.manageable(c, id!); return S.versions(c.store, id!, true); }],
  ['POST', /^manage\/games\/([\w-]+)\/versions$/, (c, [id], b) => S.createVersion(c, id!, b)],
  ['POST', /^manage\/versions\/([\w-]+)\/publish$/, (c, [id]) => S.publishVersion(c, id!)],
  ['DELETE', /^manage\/versions\/([\w-]+)$/, (c, [id]) => S.deleteVersion(c, id!)],

  ['GET', /^admin\/users$/, (c, _, __, q) => S.adminUsers(c, q.get('q') ?? '', accounts)],
  ['POST', /^admin\/users$/, (c, _, b) => S.adminCreateUser(c, b, accounts)],
  ['POST', /^admin\/users\/([\w-]+)\/verify$/, (c, [id]) => S.adminVerification(c, id!, 'mark', accounts)],
  ['POST', /^admin\/users\/([\w-]+)\/verify-email$/, (c, [id]) => S.adminVerification(c, id!, 'send', accounts)],
  ['PATCH', /^admin\/users\/([\w-]+)$/, (c, [id], b) => S.adminUpdateUser(c, id!, b)],
  ['GET', /^admin\/analytics$/, (c) => S.analytics(c)],
  ['GET', /^admin\/news$/, async (c) => { S.requireRole(c, 'admin'); return (await c.store.list<any>('news')).sort((a, b) => b.publishedAt - a.publishedAt); }],
  ['POST', /^admin\/news$/, (c, _, b) => S.saveNews(c, null, b)],
  ['PUT', /^admin\/news\/([\w-]+)$/, (c, [id], b) => S.saveNews(c, id!, b)],
  ['DELETE', /^admin\/news\/([\w-]+)$/, (c, [id]) => S.deleteNews(c, id!)],
  ['GET', /^admin\/tickets$/, async (c) => { S.requireRole(c, 'admin'); return (await c.store.list<any>('tickets')).sort((a, b) => b.updatedAt - a.updatedAt); }],

  ['GET', /^launcher\/config$/, async () => ({
    apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
    authBase: isMemory() ? `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com` : 'https://identitytoolkit.googleapis.com',
    tokenBase: isMemory() ? `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/securetoken.googleapis.com` : 'https://securetoken.googleapis.com',
  })],
  ['GET', /^launcher\/catalog(?:\/(mac))?$/, async (c, [os]) => {
    const platform = os === 'mac' ? 'mac' : 'windows';
    const me = S.requireUser(c);
    const lib = await c.store.list<any>('library', { userId: me.id });
    const games = await S.listGames(c);
    const news = await S.listNews(c.store);
    return {
      news: news.slice(0, 6).map((n) => ({ slug: n.slug, title: n.title, excerpt: n.excerpt, kind: n.kind, cover: mediaUrl(n.cover), publishedAt: n.publishedAt })),
      user: { username: me.username, email: me.email, avatar: mediaUrl(me.avatar) },
      games: await Promise.all(games.map(async (g) => {
        const vs = (await S.versions(c.store, g.id)).filter((v) => (v.platform ?? 'windows') === platform);
        return { id: g.id, slug: g.slug, title: g.title, tagline: g.tagline, status: g.status, featured: g.featured, version: vs[0]?.version ?? '', platforms: g.platforms, cover: mediaUrl(g.cover),
          hero: mediaUrl(g.hero), screenshots: (g.screenshots ?? []).map(mediaUrl), description: g.description, genre: g.genre, developer: g.developer, releaseDate: g.releaseDate,
          trailer: g.trailer, reqMin: g.reqMin, reqRec: g.reqRec,
          lastPlayedAt: lib.find((l) => l.gameId === g.id)?.lastPlayedAt ?? 0, patchNotes: vs.map((v) => ({ version: v.version, changelog: v.changelog })),
          size: vs[0]?.files.reduce((n, f) => n + f.size, 0) ?? 0 };
      })),
    };
  }],
  ['GET', /^launcher\/manifest\/([\w-]+)(?:\/(mac))?$/, (c, [id, os]) => S.manifest(c, id!, os === 'mac' ? 'mac' : 'windows')],
  ['POST', /^launcher\/ticket\/([\w-]+)$/, async (c, [id]) => {
    const key = process.env.LAUNCH_PRIVATE_KEY?.replace(/\\n/g, '\n');
    if (!key) throw new S.ApiError(503, 'The launch key is not configured on the server.');
    return { ticket: await S.launchTicket(c, id!, key) };
  }],
];

async function handle(req: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  const joined = path.join('/');
  if (!isConfigured()) return NextResponse.json({ error: 'The backend is not connected yet (Firebase settings are missing).' }, { status: 503 });

  if (joined === 'dev-outbox' && isMemory()) return NextResponse.json(outbox);
  if (joined === 'dev-blob' && isMemory()) {
    const p = req.nextUrl.searchParams.get('p') ?? '';
    const headers = { 'Access-Control-Allow-Origin': '*' };
    if (req.method === 'PUT') { memoryFiles.set(p, new Uint8Array(await req.arrayBuffer())); return new NextResponse(null, { headers }); }
    const data = memoryFiles.get(p);
    if (!data) return new NextResponse(null, { status: 404 });
    const from = Number(req.headers.get('range')?.match(/bytes=(\d+)-/)?.[1] ?? 0);
    return new NextResponse(Buffer.from(data.subarray(from)), { status: from ? 206 : 200, headers });
  }
  // public images: the bucket is private, the server hands out short-lived links (builds/ is never reachable here)
  if (path[0] === 'media' && req.method === 'GET') {
    const p = joined.slice('media/'.length);
    if (!p.startsWith('media/') || p.includes('..')) return new NextResponse(null, { status: 404 });
    return NextResponse.redirect(await backend().blobs.downloadUrl(p), { status: 302, headers: { 'Cache-Control': 'public, max-age=1800' } });
  }
  try {
    for (const [method, re, fn] of routes) {
      const m = method === req.method && joined.match(re);
      if (!m) continue;
      let body: any = {};
      if (method !== 'GET' && method !== 'DELETE') body = (await req.json().catch(() => ({}))) ?? {};
      return NextResponse.json((await fn(await context(req), m.slice(1), body, req.nextUrl.searchParams)) ?? { ok: true });
    }
    return NextResponse.json({ error: 'Unknown endpoint.' }, { status: 404 });
  } catch (e) {
    if (e instanceof S.ApiError) return NextResponse.json({ error: e.message }, { status: e.status });
    console.error(e);
    return NextResponse.json({ error: 'Server error.' }, { status: 500 });
  }
}
export { handle as GET, handle as POST, handle as PUT, handle as PATCH, handle as DELETE };
