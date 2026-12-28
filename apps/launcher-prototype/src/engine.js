// Download, verify, update, delete, launch. Also runs without Electron (for tests).
const fs = require('node:fs');
const fsp = fs.promises;
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');

const hashFile = (file) => new Promise((res, rej) => {
  const h = crypto.createHash('sha256');
  fs.createReadStream(file).on('data', (d) => h.update(d)).on('error', rej).on('end', () => res(h.digest('hex')));
});
function inside(root, rel) {
  const full = path.resolve(root, rel);
  if (!full.startsWith(path.resolve(root) + path.sep)) throw new Error(`Forbidden path: ${rel}`);
  return full;
}
const size = async (f) => (await fsp.stat(f).catch(() => null))?.size ?? -1;
const matches = async (file, meta) => (await size(file)) === meta.size && (await hashFile(file)) === meta.sha256;

function createEngine({ stateDir, libraryDir, api }) {
  const stateFile = path.join(stateDir, 'installed.json');
  const load = () => { try { return JSON.parse(fs.readFileSync(stateFile, 'utf8')); } catch { return {}; } };
  const save = (s) => { fs.mkdirSync(stateDir, { recursive: true }); fs.writeFileSync(stateFile + '.tmp', JSON.stringify(s, null, 2)); fs.renameSync(stateFile + '.tmp', stateFile); };
  const checkId = (id) => { if (!/^[\w-]+$/.test(id)) throw new Error('Invalid ID.'); return id; };

  async function fetchFile(meta, part, signal, onBytes) {
    let have = await size(part);
    if (have > meta.size) { await fsp.rm(part); have = -1; }
    if (have === meta.size) return onBytes(have);
    const r = await fetch(meta.url, { signal, headers: have > 0 ? { Range: `bytes=${have}-` } : {} });
    if (!r.ok) throw new Error(`Download error (${r.status}): ${meta.path}`);
    const resume = r.status === 206;
    let done = resume ? have : 0;
    onBytes(done);
    const out = await fsp.open(part, resume ? 'a' : 'w');
    try {
      for await (const chunk of r.body) {
        await out.write(chunk);
        done += chunk.length;
        if (done > meta.size) throw new Error(`The server sent more data than expected: ${meta.path}`);
        onBytes(done);
      }
    } finally { await out.close(); }
  }

  /** Install, update and repair in one: downloads only missing or changed files. Can be paused and resumed. */
  async function install(gameId, title, signal, onProgress = () => {}) {
    const m = await api(`launcher/manifest/${checkId(gameId)}${process.platform === 'darwin' ? '/mac' : ''}`);
    const state = load();
    const old = state[gameId];
    const dir = old?.dir ?? path.join(libraryDir, gameId);
    await fsp.mkdir(dir, { recursive: true });
    const todo = [];
    for (const [i, f] of m.files.entries()) {
      signal?.throwIfAborted();
      onProgress({ phase: 'check', done: i, total: m.files.length });
      if (!(await matches(inside(dir, f.path), f))) todo.push(f);
    }
    const total = todo.reduce((n, f) => n + f.size, 0);
    let before = 0;
    for (const f of todo) {
      const part = inside(dir, `${f.path}.${f.sha256.slice(0, 12)}.part`);
      await fsp.mkdir(path.dirname(part), { recursive: true });
      await fetchFile(f, part, signal, (n) => onProgress({ phase: 'download', done: before + n, total }));
      before += f.size;
    }
    for (const [i, f] of todo.entries()) {
      onProgress({ phase: 'install', done: i, total: todo.length });
      const final = inside(dir, f.path);
      const part = inside(dir, `${f.path}.${f.sha256.slice(0, 12)}.part`);
      if (!(await matches(part, f))) { await fsp.rm(part, { force: true }); throw new Error(`Corrupted file, try again: ${f.path}`); }
      await fsp.rm(final, { force: true });
      await fsp.rename(part, final);
    }
    const keep = new Set(m.files.map((f) => f.path));
    for (const f of old?.files ?? []) if (!keep.has(f.path)) await fsp.rm(inside(dir, f.path), { force: true });
    const next = load();
    next[gameId] = { title, dir, version: m.version, entry: m.entry, files: m.files.map(({ path: p, size: s, sha256 }) => ({ path: p, size: s, sha256 })) };
    save(next);
    onProgress({ phase: 'done', done: 1, total: 1 });
  }

  async function uninstall(gameId) {
    const state = load();
    const g = state[checkId(gameId)];
    // only the game's own subfolder is deleted, never the library root
    const dir = g?.dir ?? path.join(libraryDir, gameId);
    if (path.basename(dir) !== gameId) throw new Error('Unexpected install folder, not deleting it.');
    await fsp.rm(dir, { recursive: true, force: true });
    delete state[gameId];
    save(state);
  }

  async function verify(gameId) {
    const g = load()[gameId];
    if (!g) return ['The game is not installed.'];
    const bad = [];
    for (const f of g.files) if (!(await matches(inside(g.dir, f.path), f))) bad.push(f.path);
    return bad;
  }

  /** No launch without an online ticket: the server issues it, the game verifies it. */
  async function launch(gameId, currentVersion) {
    const g = load()[checkId(gameId)];
    if (!g) throw new Error('The game is not installed.');
    if (currentVersion && g.version !== currentVersion) throw new Error('Update the game before playing.');
    if ((await verify(gameId)).length) throw new Error('Corrupted or modified files. Run Verify and repair.');
    const { ticket } = await api(`launcher/ticket/${gameId}`, 'POST');
    const exe = inside(g.dir, g.entry);
    // downloaded files carry no executable bit on macOS
    if (process.platform !== 'win32') await fsp.chmod(exe, 0o755);
    await new Promise((res, rej) => {
      const p = spawn(exe, [], { cwd: path.dirname(exe), detached: true, stdio: 'ignore', env: { ...process.env, AXION_TICKET: ticket } });
      p.once('spawn', () => { p.unref(); res(); });
      p.once('error', rej);
    });
  }
  return { installed: load, install, uninstall, verify, launch };
}
module.exports = { createEngine };
