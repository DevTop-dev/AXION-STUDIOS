// Run with: npm test. Auth emulator + in-memory data store + real HTTP + the launcher engine.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { createEngine } = require('../apps/launcher-prototype/src/engine.js');
const { createSession } = require('../apps/launcher-prototype/src/session.js');

const SITE = process.env.SITE_URL ?? 'http://localhost:3000';
const EMU = `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST ?? 'localhost:9099'}`;
const ID = `${EMU}/identitytoolkit.googleapis.com/v1`;
let passed = 0;
const ok = (name) => { passed++; console.log('  ✓', name); };
const post = async (url, body) => (await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).json();
const call = async (token, p, method = 'GET', body) => {
  const r = await fetch(`${SITE}/api/${p}`, { method, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, body: await r.json().catch(() => ({})) };
};
const must = async (...a) => { const r = await call(...a); assert.equal(r.status, 200, `${a[1]} → ${r.status} ${r.body.error}`); return r.body; };
const outbox = async () => (await fetch(`${SITE}/api/dev-outbox`)).json();
const lastCode = async (email) => (await outbox()).filter((m) => m.to === email && /login code/.test(m.subject)).at(-1).subject.slice(-6);
async function confirm(token, email) {
  if (!(await must(token, 'me')).codeRequired) return;
  assert.equal((await call(token, 'me/data')).status, 403, 'nothing works before the code');
  await must(token, 'auth/code', 'POST');
  await must(token, 'auth/code/verify', 'POST', { code: await lastCode(email) });
}
const signIn = async (email) => {
  await new Promise((r) => setTimeout(r, 1100)); // a new sign-in second means a new session
  const t = (await post(`${ID}/accounts:signInWithPassword?key=demo`, { email, password: 'test-password-1', returnSecureToken: true })).idToken;
  await confirm(t, email); return t;
};
async function account(email, username, verify = true) {
  const s = await post(`${ID}/accounts:signUp?key=demo`, { email, password: 'test-password-1', returnSecureToken: true });
  await must(s.idToken, 'me', 'POST', { username, newsletter: username === 'jatekos' });
  if (verify) {
    await post(`${ID}/accounts:sendOobCode?key=demo`, { requestType: 'VERIFY_EMAIL', idToken: s.idToken });
    const { oobCodes } = await (await fetch(`${EMU}/emulator/v1/projects/demo-axion/oobCodes`)).json();
    await fetch(oobCodes.filter((c) => c.email === email).at(-1).oobLink);
  }
  return { token: await signIn(email), id: s.localId };
}
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');

const admin = await account('admin@example.test', 'admin');
const dev = await account('dev@example.test', 'builder');
const user = await account('user@example.test', 'jatekos');
const fresh = await account('new@example.test', 'ujonc', false);

assert.equal((await call(null, 'admin/users')).status, 401);
assert.equal((await call(user.token, 'admin/users')).status, 403);
assert.equal((await call(user.token, 'manage/games', 'POST', { title: 'Hack' })).status, 403);
await must(user.token, 'me', 'PATCH', { role: 'admin', displayName: 'x' });
assert.equal((await must(user.token, 'me')).user.role, 'user');
assert.equal((await call('hamis.token.itt', 'me')).status, 401);
ok('users cannot escalate; anonymous and forged tokens are rejected');

await must(admin.token, `admin/users/${dev.id}`, 'PATCH', { role: 'developer', position: 'Programmer' });
assert.equal((await call(admin.token, `admin/users/${admin.id}`, 'PATCH', { role: 'user' })).status, 400);
const input = { title: 'Test Game', genre: 'Action', platforms: ['windows'], status: 'available', developer: 'AXION STUDIOS', published: true, featured: true };
const game = await must(dev.token, 'manage/games', 'POST', input);
assert.equal(game.featured, false);
const other = await must(admin.token, 'manage/games', 'POST', { ...input, title: 'Other Project' });
assert.equal((await call(dev.token, `manage/games/${other.id}`, 'PUT', input)).status, 403);
assert.equal((await call(dev.token, `manage/games/${game.id}`, 'DELETE')).status, 403);
assert.equal((await call(dev.token, 'admin/analytics')).status, 403);
ok('a Game Builder manages only their own project and cannot delete or feature');

const png = Buffer.from('89504e470d0a1a0a', 'hex');
const up = await must(dev.token, 'uploads', 'POST', { scope: 'game', gameId: game.id, contentType: 'image/png' });
await fetch(up.url, { method: 'PUT', body: png });
assert.equal((await fetch(`${SITE}/api/media/${up.path}`)).status, 200);
assert.equal((await fetch(`${SITE}/api/media/builds/x/y`)).status, 404);
ok('image upload works; builds are not reachable through /media');

const exe = Buffer.from('#!/bin/sh\nprintf %s "$AXION_TICKET" > ticket.txt\n');
const big = crypto.randomBytes(3_000_000);
async function release(version, files) {
  const meta = Object.entries(files).map(([p, b]) => ({ path: p, size: b.length, sha256: sha(b) }));
  const v = await must(dev.token, `manage/games/${game.id}/versions`, 'POST', { version, entry: 'game.exe', changelog: `Version ${version}`, files: meta });
  assert.equal((await call(dev.token, `manage/versions/${v.id}/publish`, 'POST')).status, 409);
  for (const u of v.uploads) await fetch(u.url, { method: 'PUT', body: files[u.path] });
  await must(dev.token, `manage/versions/${v.id}/publish`, 'POST');
}
assert.equal((await call(dev.token, `manage/games/${game.id}/versions`, 'POST', { version: '0.0.1', entry: 'game.exe', changelog: 'x', files: [{ path: '../game.exe', size: 1, sha256: sha('a') }] })).status, 400);
await release('1.0.0', { 'game.exe': exe, 'data/big.pak': big, 'data/old.txt': Buffer.from('regi') });
ok('incomplete builds cannot be published; path traversal rejected');

assert.equal((await call(null, `launcher/manifest/${game.id}`)).status, 401);
assert.equal((await call(fresh.token, `launcher/manifest/${game.id}`)).status, 403);
assert.equal((await call(user.token, `launcher/ticket/${game.id}`, 'POST')).status, 403);
ok('downloads need a verified account; tickets need an installed game');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vk-'));
let saved = null;
const session = createSession({ getServer: () => SITE, vault: { read: () => saved, write: (v) => { saved = v; } } });
await new Promise((r) => setTimeout(r, 1100));
await session.login('user@example.test', 'test-password-1');
await assert.rejects(session.api('launcher/catalog'), /login code/);
await session.api('auth/code', 'POST');
await assert.rejects(session.api('auth/code/verify', 'POST', { code: 'abcdef' }), /Wrong code/);
await session.api('auth/code/verify', 'POST', { code: await lastCode('user@example.test') });
assert.ok(!JSON.stringify(saved).includes('test-password'));
const engine = createEngine({ stateDir: tmp, libraryDir: path.join(tmp, 'games'), api: session.api });
const dir = path.join(tmp, 'games', game.id);

// simulate an interrupted download: a partial .part file must be resumed
fs.mkdirSync(path.join(dir, 'data'), { recursive: true });
fs.writeFileSync(path.join(dir, `data/big.pak.${sha(big).slice(0, 12)}.part`), big.subarray(0, 1_000_000));
const seen = [];
await engine.install(game.id, game.title, undefined, (p) => p.phase === 'download' && seen.push(p.done));
assert.ok(seen.some((n) => n >= 1_000_000 && n < 1_100_000), 'resumes where it stopped');
assert.equal(sha(fs.readFileSync(path.join(dir, 'data/big.pak'))), sha(big));
ok('the launcher installs, resumes a partial download, checksum matches');

const aborted = new AbortController(); aborted.abort();
await assert.rejects(engine.install(game.id, game.title, aborted.signal));
fs.chmodSync(path.join(dir, 'game.exe'), 0o755);
await engine.launch(game.id, '1.0.0');
await new Promise((r) => setTimeout(r, 500));
const [h, p, s] = fs.readFileSync(path.join(dir, 'ticket.txt'), 'utf8').split('.');
const pub = crypto.createPublicKey(crypto.createPrivateKey(process.env.LAUNCH_PRIVATE_KEY.replace(/\\n/g, '\n')));
assert.ok(crypto.verify('sha256', Buffer.from(`${h}.${p}`), { key: pub, dsaEncoding: 'ieee-p1363' }, Buffer.from(s, 'base64url')));
assert.equal(JSON.parse(Buffer.from(p, 'base64url')).game, game.slug);
ok('the game receives a valid signed launch ticket');

fs.appendFileSync(path.join(dir, 'data/big.pak'), 'x');
await assert.rejects(engine.launch(game.id, '1.0.0'), /Corrupted/);
await engine.install(game.id, game.title);
assert.deepEqual(await engine.verify(game.id), []);
ok('modified files block launch; repair restores them');

await release('1.1.0', { 'game.exe': exe, 'data/big.pak': big, 'data/new.txt': Buffer.from('uj') });
await assert.rejects(engine.launch(game.id, '1.1.0'), /Update the game/);
let total = 0;
await engine.install(game.id, game.title, undefined, (x) => { if (x.phase === 'download') total = x.total; });
assert.equal(total, 2);
assert.ok(!fs.existsSync(path.join(dir, 'data/old.txt')));
const mine = await must(user.token, 'me/data');
assert.equal(mine.notifications.length, 1);
ok('update downloads only changes, removes old files, notifies');

await must(user.token, `reviews/${game.id}`, 'POST', { rating: 4, body: 'good' });
await must(user.token, `reviews/${game.id}`, 'POST', { rating: 5, body: 'better' });
assert.equal((await call(fresh.token, `reviews/${game.id}`, 'POST', { rating: 1 })).status, 403);
await must(user.token, `wishlist/${game.id}`, 'POST');
const page = await (await fetch(`${SITE}/games/${game.slug}`)).text();
assert.ok(page.includes('5.0 / 5') && page.includes('Version 1.1.0'));
ok('one review per user; game page shows real data');

await must(null, 'tickets', 'POST', { category: 'bug', email: 'v@example.test', subject: 'A bug', body: 'A longer description of the problem.' });
await must(user.token, 'tickets', 'POST', { category: 'technical', subject: 'Will not start', body: 'A longer description of the problem.' });
const tickets = await must(admin.token, 'admin/tickets');
const own = tickets.find((t) => t.userId === user.id);
assert.equal((await call(dev.token, `tickets/${own.id}`, 'POST', { body: 'x' })).status, 403);
await must(admin.token, `tickets/${own.id}`, 'POST', { body: 'Looking into it.', status: 'answered' });
await must(admin.token, 'admin/news', 'POST', { title: 'First news', excerpt: 'Short', body: 'Text', kind: 'news', published: true });
assert.ok((await (await fetch(`${SITE}/news`)).text()).includes('First news'));
ok('tickets and news work');

// owner protection
const second = await account('second@example.test', 'second');
await must(admin.token, `admin/users/${second.id}`, 'PATCH', { role: 'admin' });
assert.equal((await call(second.token, `admin/users/${admin.id}`, 'PATCH', { role: 'user' })).status, 403);
assert.equal((await call(second.token, `admin/users/${admin.id}`, 'PATCH', { suspended: true })).status, 403);
assert.equal((await call(second.token, `admin/users/${dev.id}`, 'PATCH', { role: 'admin' })).status, 403);
assert.equal((await call(second.token, `admin/users/${second.id}`, 'PATCH', { role: 'owner' })).status, 403);
ok('the owner is protected; administrators cannot create admins or owners');
const secret = await must(admin.token, 'manage/games', 'POST', { ...input, title: 'Builder Tool', featured: false, visibility: 'builders' });
assert.equal(secret.visibility, 'builders');
const names = async (t) => (await must(t, 'launcher/catalog')).games.map((g) => g.title);
assert.ok((await names(dev.token)).includes('Builder Tool') && (await names(admin.token)).includes('Builder Tool'));
assert.ok(!(await names(user.token)).includes('Builder Tool'));
assert.equal((await call(user.token, `launcher/manifest/${secret.id}`)).status, 404);
assert.equal((await call(user.token, `wishlist/${secret.id}`, 'POST')).status, 404);
assert.equal((await call(null, 'games/restricted')).status, 401);
assert.deepEqual(await must(user.token, 'games/restricted'), []);
assert.equal((await call(user.token, `games/restricted/${secret.slug}`)).status, 404);
assert.equal((await must(dev.token, `games/restricted/${secret.slug}`)).game.title, 'Builder Tool');
assert.ok(!(await (await fetch(`${SITE}/games`)).text()).includes('Builder Tool'), 'not in the public page');
assert.ok(!(await (await fetch(`${SITE}/games/${secret.slug}`)).text()).includes('Builder Tool'), 'nor at its address');
await must(admin.token, `manage/games/${secret.id}`, 'PUT', { ...input, title: 'Builder Tool', visibility: 'people', viewers: 'Jatekos' });
assert.ok((await names(user.token)).includes('Builder Tool') && !(await names(dev.token)).includes('Builder Tool'));
assert.equal((await must(dev.token, `manage/games/${game.id}`, 'PUT', { ...input, visibility: 'admins' })).visibility, 'everyone');
ok('visibility: a game is seen and downloaded only by those the admin chose');

const world = JSON.stringify({ pieces: [['floor_grass', 0, 0, 0, 0], ['start', 0, 0, 0, 0]] });
const { code } = await must(null, 'worlds', 'POST', { name: 'My world', author: 'Bela', data: world });
assert.equal((await must(null, `worlds/${code}`)).data, world);
assert.equal((await call(null, 'worlds', 'POST', { name: 'x', author: 'y', data: '{"pieces":5}' })).status, 400);
assert.equal((await call(null, 'worlds/AAAAAAAA')).status, 404);
assert.ok((await (await fetch(`${SITE}/world/${code}`)).text()).includes('My world'));
ok('a world can be sent in, read back by its code and shown on its page');

assert.equal((await call(admin.token, 'manage/games', 'POST', { ...input, title: 'No platform', platforms: [] })).status, 400);

await must(admin.token, `admin/users/${user.id}`, 'PATCH', { suspended: true });
assert.equal((await call(user.token, `launcher/manifest/${game.id}`)).status, 403);
await assert.rejects(engine.launch(game.id, '1.1.0'), /suspended/);
await engine.uninstall(game.id);
assert.ok(!fs.existsSync(dir));
const a = await must(admin.token, 'admin/analytics');
assert.ok(a.downloads === 2 || a.downloads === 1);
assert.ok(a.audit.some((x) => x.action === 'user.update'));
ok('suspended accounts cannot download or launch; uninstall and audit log work');
assert.ok((await outbox()).some((m) => m.to === 'user@example.test' && m.subject.startsWith('Welcome')));
assert.ok((await outbox()).some((m) => m.to === 'user@example.test' && m.subject === 'Re: Will not start' && m.text === 'Looking into it.' && m.from === 'support'));
ok('welcome and support replies are emailed; nothing works before the login code');

await must(admin.token, `admin/users/${user.id}`, 'PATCH', { suspended: false });
const news = (await must(admin.token, 'admin/news'))[0];
assert.equal((await call(dev.token, `admin/news/${news.id}/send`, 'POST', {})).status, 403);
assert.equal((await call(admin.token, `admin/news/${news.id}/send`, 'POST', { username: 'builder' })).status, 400);
assert.deepEqual(await must(admin.token, `admin/news/${news.id}/send`, 'POST', { subject: 'Hello' }), { sent: 1, left: 0, already: 0 });
assert.equal((await must(admin.token, `admin/news/${news.id}/send`, 'POST', {})).sent, 0);
const letter = (await outbox()).find((m) => m.subject === 'Hello');
assert.equal(letter.to, 'user@example.test');
const link = new URL(letter.unsubscribe);
assert.equal((await call(null, 'unsubscribe', 'POST', { u: user.id, t: 'forged' })).status, 400);
await must(null, 'unsubscribe', 'POST', { u: link.searchParams.get('u'), t: link.searchParams.get('t') });
assert.equal((await must(admin.token, 'admin/users?q=jatekos'))[0].newsletter, false);
ok('news goes only to people who opted in, once, and they can unsubscribe');

assert.equal((await call(dev.token, 'admin/content', 'PUT', { 'home.about': 'hack' })).status, 403);
await must(admin.token, 'admin/content', 'PUT', { 'home.about': 'Edited about text', 'support.faq': 'Question one\nAnswer one' });
assert.ok((await (await fetch(`${SITE}/`)).text()).includes('Edited about text'));
assert.ok((await (await fetch(`${SITE}/support`)).text()).includes('Question one'));
assert.equal((await must(dev.token, `manage/games/${game.id}`, 'PUT', { ...input, studioRating: 5 })).studioRating, 0);
assert.equal((await must(admin.token, `manage/games/${game.id}`, 'PUT', { ...input, studioRating: 4.5 })).studioRating, 4.5);
ok('admin edits site text and the studio rating; a Game Builder cannot');
{
  const app = 'Game.app/Contents/MacOS/Game';
  const body = { platform: 'mac', version: '1.0.0', changelog: 'mac', files: [{ path: app, size: exe.length, sha256: sha(exe) }] };
  assert.equal((await call(dev.token, `manage/games/${game.id}/versions`, 'POST', { ...body, entry: app, files: [{ path: 'game.exe', size: 1, sha256: sha('a') }] })).status, 400);
  const before = await must(dev.token, `launcher/manifest/${game.id}/mac`).catch(() => null);
  assert.equal(before, null);
  const m = await must(dev.token, `manage/games/${game.id}/versions`, 'POST', { ...body, entry: app });
  for (const u of m.uploads) await fetch(u.url, { method: 'PUT', body: exe });
  await must(dev.token, `manage/versions/${m.id}/publish`, 'POST');
  assert.equal((await must(dev.token, `launcher/manifest/${game.id}/mac`)).entry, app);
  assert.equal((await must(dev.token, `launcher/manifest/${game.id}`)).entry, 'game.exe');
}
ok('macOS and Windows builds are served separately');
console.log(`\n${passed} test groups passed.`);

/* administrators can add verified users and handle verification */
const added = await must(admin.token, 'admin/users', 'POST', { email: 'added@example.com', username: 'added_one', password: 'test-password-1' });
assert.equal((await must(admin.token, 'admin/users?q=added_one'))[0].verified, true);
assert.equal((await call(admin.token, 'admin/users', 'POST', { email: 'added@example.com', username: 'other_name' })).status, 409);
assert.equal((await call(admin.token, 'admin/users', 'POST', { email: 'new@example.com', username: 'added_one' })).status, 409);
assert.equal((await call(null, 'admin/users', 'POST', { email: 'x@example.com', username: 'nobody' })).status, 401);
assert.equal((await must(admin.token, 'admin/users', 'POST', { email: 'linked@example.com', username: 'other_name' })).emailed, true);
assert.equal((await call(admin.token, `admin/users/${added.id}/verify`, 'POST')).status, 400);
const plain = (await post(`${ID}/accounts:signUp?key=demo`, { email: 'plain@example.com', password: 'test-password-1', returnSecureToken: true })).idToken;
const plainId = (await must(plain, 'me', 'POST', { username: 'plain_one' })).id;
assert.equal((await call(plain, `admin/users/${plainId}/verify`, 'POST')).status, 403);
await must(admin.token, `admin/users/${plainId}/verify-email`, 'POST');
assert.equal((await call(admin.token, `admin/users/${plainId}/verify-email`, 'POST')).status, 429);
await must(admin.token, `admin/users/${plainId}/verify`, 'POST');
assert.equal((await must(admin.token, 'admin/users?q=plain_one'))[0].verified, true);
console.log('ok - admin can add verified users and send verification emails');
