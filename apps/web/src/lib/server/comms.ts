// Login codes, account emails, newsletters, support replies and editable site text.
import { createHmac, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import { ApiError, requireRole, str, type Ctx } from './services.ts';
import { sendMail, mailReady, siteUrl, secret, unsubscribeToken, type Mail } from './mail.ts';
import { CONTENT, mediaUrl, type News, type User } from '../../../../../packages/shared/src/index.ts';

const fail = (s: number, m: string): never => { throw new ApiError(s, m); };
const audit = (c: Ctx, action: string, target: string) => c.store.set('audit', randomUUID(), { at: Date.now(), actor: c.me?.username ?? '', actorId: c.me?.id ?? '', action, target });
const hash = (uid: string, code: string) => createHmac('sha256', secret()).update(`code:${uid}:${code}`).digest();

/* ---------- second step for email+password sign-ins ---------- */
export const sessionId = (uid: string, authTime: number) => `${uid}_${authTime}`;
export async function sendLoginCode(c: Ctx) {
  const id = c.identity ?? fail(401, 'Please sign in.');
  if (!id.codeRequired) return;
  const old = await c.store.get<any>('logincodes', id.uid);
  const now = Date.now();
  if (old && old.expires > now && now - old.sentAt < 60_000) return; // the unused code is still on its way
  const recent: number[] = (old?.recent ?? []).filter((t: number) => t > now - 3600_000);
  if (recent.length >= 5) fail(429, 'Too many codes requested. Try again in an hour.');
  const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
  await c.store.set('logincodes', id.uid, { hash: hash(id.uid, code).toString('hex'), expires: now + 600_000, attempts: 0, sentAt: now, recent: [...recent, now] });
  await sendMail([{ from: 'support', to: id.email, subject: `Your AXION login code: ${code}`, text: `Your login code is ${code}\n\nIt works for 10 minutes. If you did not try to sign in, change your password.` }]);
}
export async function verifyLoginCode(c: Ctx, code: unknown) {
  const id = c.identity ?? fail(401, 'Please sign in.');
  const row = await c.store.get<any>('logincodes', id.uid);
  if (!row || row.expires < Date.now() || row.attempts >= 5) fail(400, 'This code has expired, ask for a new one.');
  await c.store.increment('logincodes', id.uid, { attempts: 1 });
  if (!timingSafeEqual(hash(id.uid, str(code, 'code', 6, 6)), Buffer.from(row.hash, 'hex'))) fail(400, 'Wrong code.');
  await c.store.update('logincodes', id.uid, { expires: 0 });
  await c.store.set('sessions', sessionId(id.uid, id.authTime), { userId: id.uid, at: Date.now() });
}

/* ---------- account emails ---------- */
export async function welcome(user: User) {
  if (!mailReady()) return;
  await sendMail([{ from: 'support', to: user.email, subject: 'Welcome to AXION STUDIOS', text: `Hi ${user.username},\n\nyour AXION account has been created. You can now wishlist games, write reviews and sign in to the launcher.`, link: { label: 'Open your account', url: `${siteUrl()}/account` } }])
    .catch((e) => console.error(e)); // a mail hiccup must not undo the registration
}
export async function accountMail(to: string, subject: string, text: string, link: { label: string; url: string }) {
  if (!mailReady()) return false;
  await sendMail([{ from: 'support', to, subject, text, link }]);
  return true;
}
export async function sendVerification(c: Ctx, link: (email: string) => Promise<string>) {
  const id = c.identity ?? fail(401, 'Please sign in.');
  if (id.verified) return;
  const old = await c.store.get<any>('verifymails', id.uid);
  if (old && Date.now() - old.at < 60_000) fail(429, 'Wait a minute before asking for another email.');
  await c.store.set('verifymails', id.uid, { at: Date.now() });
  await sendMail([{ from: 'support', to: id.email, subject: 'Verify your email address', text: 'Confirm that this address is yours to unlock downloads and reviews.', link: { label: 'Verify email', url: await link(id.email) } }]);
}

/* ---------- newsletter: only people who opted in ---------- */
const DAILY = 80; // the free mail plan allows 100 a day; keep room for login codes
export async function sendNews(c: Ctx, newsId: string, b: any) {
  requireRole(c, 'admin');
  if (!mailReady()) fail(503, 'Email is not configured yet.');
  const n = (await c.store.get<News>('news', newsId)) ?? fail(404, 'Article not found.');
  if (!n.published) fail(400, 'Publish the article before emailing it.');
  const subject = str(b.subject, 'subject', 150) || n.title;
  const only = str(b.username, 'username', 20).toLowerCase();
  let users = (await c.store.list<User>('users', { newsletter: true })).filter((u) => !u.suspended);
  if (only) {
    users = users.filter((u) => u.username.toLowerCase() === only);
    if (!users.length) fail(400, 'No such user, or they have not agreed to receive emails.');
  }
  const done = new Set((await c.store.list<any>('deliveries', { newsId })).map((d) => d.userId));
  const waiting = users.filter((u) => !done.has(u.id));
  const day = new Date().toISOString().slice(0, 10);
  const used = (await c.store.get<any>('mailquota', day))?.count ?? 0;
  const batch = waiting.slice(0, Math.max(0, DAILY - used));
  const mails: Mail[] = batch.map((u) => ({ from: 'news', to: u.email, subject, text: `${n.title}\n\n${n.body}`,
    image: n.cover ? `${siteUrl()}${mediaUrl(n.cover)}` : undefined, link: { label: 'Read on the website', url: `${siteUrl()}/news/${n.slug}` },
    unsubscribe: `${siteUrl()}/unsubscribe?u=${u.id}&t=${unsubscribeToken(u.id)}` }));
  await sendMail(mails);
  for (const u of batch) await c.store.set('deliveries', `${newsId}_${u.id}`, { newsId, userId: u.id, at: Date.now() });
  await c.store.set('mailquota', day, { count: used + batch.length });
  await audit(c, 'news.email', `${subject}: ${batch.length}`);
  return { sent: batch.length, left: waiting.length - batch.length, already: users.length - waiting.length };
}
export async function unsubscribe(c: Ctx, b: any) {
  const uid = str(b.u, 'user', 128, 1);
  if (str(b.t, 'token', 100, 1) !== unsubscribeToken(uid)) fail(400, 'This link is not valid.');
  if (await c.store.get('users', uid)) await c.store.update('users', uid, { newsletter: false });
}

/* ---------- support ---------- */
export async function mailReply(to: string, subject: string, body: string) {
  if (!mailReady() || !body) return false;
  await sendMail([{ from: 'support', to, subject: `Re: ${subject}`, text: body }]);
  return true;
}

/* ---------- editable site text ---------- */
export async function saveContent(c: Ctx, b: any) {
  requireRole(c, 'admin');
  const values = Object.fromEntries(Object.keys(CONTENT).map((k) => [k, str(b[k], k, 6000)]));
  await c.store.set('content', 'site', values);
  await audit(c, 'content.update', 'site text');
}
