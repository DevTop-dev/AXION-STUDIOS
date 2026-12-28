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
const signIn = async (email) => (await post(`${ID}/accounts:signInWithPassword?key=demo`, { email, password: 'test-password-1', returnSecureToken: true })).idToken;
async function account(email, username, verify = true) {
  const s = await post(`${ID}/accounts:signUp?key=demo`, { email, password: 'test-password-1', returnSecureToken: true });
  await must(s.idToken, 'me', 'POST', { username });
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
await session.login('user@example.test', 'test-password-1');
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
console.log(`\n${passed} test groups passed.`);
