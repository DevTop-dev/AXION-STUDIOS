const root = document.getElementById('app');
let S = { settings: {}, installed: {} }, jobs = [], tab = 'library', selected = null, message = '', needCode = false;
// all server text is inserted as textContent (no innerHTML)
function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) { if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else if (v !== false && v != null) el.setAttribute(k, v === true ? '' : v); }
  el.append(...kids.flat().filter((x) => x || x === 0));
  return el;
}
const btn = (label, onclick, cls = '') => h('button', { class: cls, onclick }, label);
const act = async (fn, reload = true) => { try { message = ''; await fn(); } catch (e) { message = e.message; } reload ? refresh() : render(); };
const url = (p) => (p ? S.settings.server + p : '');
const mb = (n) => (n / 1048576).toFixed(1) + ' MB';
const img = (src, cls) => (src ? h('img', { src: url(src), class: cls, alt: '' }) : h('div', { class: `${cls} none` }));

function actions(g) {
  const i = S.installed[g.id], j = jobs.find((x) => x.id === g.id);
  if (j) {
    const pct = Math.floor((j.done / (j.total || 1)) * 100);
    const phase = { check: 'Verifying', download: 'Downloading', install: 'Installing' }[j.phase] ?? '';
    return h('div', { class: 'job' },
      h('p', {}, j.status === 'running' ? `${phase} ${pct}%${j.phase === 'download' ? ` (${mb(j.done)} / ${mb(j.total)}, ${mb(j.speed || 0)}/s)` : ''}` : j.status === 'paused' ? 'Paused' : j.status === 'queued' ? 'Queued' : j.error),
      h('progress', { max: 100, value: pct }),
      j.status === 'running' || j.status === 'queued' ? btn('Pause', () => act(() => vk.pause(g.id), false)) : btn('Resume', () => act(() => vk.install(g.id, g.title), false), 'primary'),
      btn('Cancel', () => act(() => vk.cancel(g.id), false)));
  }
  if (!i) return g.status === 'available' && g.version ? btn(`Install (${mb(g.size)})`, () => act(() => vk.install(g.id, g.title), false), 'primary') : h('p', { class: 'dim' }, g.status === 'coming_soon' ? 'Coming Soon' : 'Not downloadable yet');
  return h('div', { class: 'row' },
    i.version !== g.version && g.version ? btn(`Update (${g.version})`, () => act(() => vk.install(g.id, g.title), false), 'primary') : btn('Play', () => act(() => vk.launch(g.id, g.version)), 'primary'),
    btn('Verify and repair', () => act(async () => { const bad = await vk.repair(g.id); if (bad.length) await vk.install(g.id, g.title); else message = 'All files are fine.'; }, false)),
    btn('Uninstall', () => act(() => vk.uninstall(g.id, g.title))));
}
function detail(g) {
  return h('section', { class: 'detail' }, img(g.cover, 'cover'), h('div', {},
    h('h1', {}, g.title), h('p', {}, g.tagline),
    h('p', { class: 'dim' }, `Version: ${S.installed[g.id]?.version ?? 'not installed'}${g.version ? `, latest: ${g.version}` : ''}`),
    actions(g), h('h2', {}, 'Patch notes'),
    g.patchNotes.length ? g.patchNotes.map((p) => h('article', {}, h('h3', {}, p.version), h('p', { class: 'pre' }, p.changelog))) : h('p', { class: 'dim' }, 'No release yet.')));
}
const card = (g) => h('button', { class: 'card', onclick: () => { selected = g.id; render(); } }, img(g.cover, 'thumb'), h('strong', {}, g.title),
  h('span', { class: 'dim' }, jobs.find((j) => j.id === g.id) ? 'Downloading' : S.installed[g.id] ? 'Installed' : g.status === 'available' ? 'Available' : 'Coming Soon'));
const shelf = (title, list, empty) => [h('h2', {}, title), list.length ? h('div', { class: 'grid' }, list.map(card)) : h('p', { class: 'dim' }, empty)];

function settingsView() {
  const server = h('input', { value: S.settings.server, id: 'server' }), dir = h('input', { value: S.settings.libraryDir, id: 'dir' }), auto = h('input', { type: 'checkbox', checked: S.settings.autoUpdate });
  return h('section', { class: 'form' }, h('h1', {}, 'Settings'), h('label', {}, 'Server address', server), h('label', {}, 'Folder for new games', dir),
    btn('Choose folder', async () => { const d = await vk.chooseDir(); if (d) dir.value = d; }),
    h('label', { class: 'check' }, auto, 'Automatic updates'),
    btn('Save settings', () => act(async () => { await vk.saveSettings({ server: server.value, libraryDir: dir.value, autoUpdate: auto.checked }); message = 'Saved.'; }), 'primary'));
}
function loginView() {
  const email = h('input', { type: 'email', autocomplete: 'username', required: true }), pass = h('input', { type: 'password', autocomplete: 'current-password', required: true });
  return h('main', { class: 'login' }, h('h1', {}, 'AXION'),
    h('form', { class: 'form', onsubmit: (e) => { e.preventDefault(); act(async () => { needCode = (await vk.login(email.value, pass.value)) === 'code'; }); } },
      h('label', {}, 'Email', email), h('label', {}, 'Password', pass), h('button', { class: 'primary' }, 'Sign in')),
    h('p', { class: 'dim' }, 'Signed up with Google? Set a password on the website under Account, Security.'),
    btn('Create an account on the website', () => act(() => vk.register(), false)), message && h('p', { role: 'status' }, message), h('details', {}, h('summary', {}, 'Server settings'), settingsView()));
}
function codeView() {
  const code = h('input', { inputmode: 'numeric', maxlength: 6, autocomplete: 'one-time-code', required: true });
  return h('main', { class: 'login' }, h('h1', {}, 'AXION'), h('p', {}, 'We emailed you a 6 digit login code.'),
    h('form', { class: 'form', onsubmit: (e) => { e.preventDefault(); act(async () => { await vk.verifyCode(code.value); needCode = false; }); } },
      h('label', {}, 'Code', code), h('button', { class: 'primary' }, 'Continue')),
    btn('Sign out', () => act(async () => { await vk.logout(); needCode = false; })), message && h('p', { role: 'status' }, message));
}
function render() {
  if (needCode) return root.replaceChildren(codeView());
  if (!S.signedIn) return root.replaceChildren(loginView());
  const games = S.catalog?.games ?? [];
  const sel = games.find((g) => g.id === selected);
  const mine = games.filter((g) => S.installed[g.id] || jobs.some((j) => j.id === g.id));
  const recent = mine.filter((g) => g.lastPlayedAt).sort((a, b) => b.lastPlayedAt - a.lastPlayedAt).slice(0, 4);
  const featured = games.find((g) => g.featured);
  let view;
  if (sel) view = detail(sel);
  else if (tab === 'library') view = h('div', {}, recent.length ? shelf('Recently Played', recent, '') : null, shelf('Game library', mine, 'No installed games yet. Browse the All games tab.'));
  else if (tab === 'games') view = h('div', {}, featured && h('button', { class: 'feature', onclick: () => { selected = featured.id; render(); } }, img(featured.cover, 'thumb'), h('div', {}, h('h2', {}, `Featured: ${featured.title}`), h('p', {}, featured.tagline))), shelf('All games', games, 'No published games yet.'));
  else if (tab === 'profile') view = h('section', { class: 'form' }, h('h1', {}, S.catalog?.user.username ?? 'Profile'), img(S.catalog?.user.avatar, 'avatar'), h('p', {}, S.catalog?.user.email ?? ''), btn('Sign out', () => act(() => vk.logout())));
  else view = settingsView();
  root.replaceChildren(h('nav', {}, h('strong', {}, 'AXION'),
    [['library', 'Library'], ['games', 'All games'], ['profile', 'Profile'], ['settings', 'Settings']].map(([k, l]) => btn(l, () => { tab = k; selected = null; message = ''; render(); }, tab === k && !sel ? 'on' : '')),
    btn('Check for updates', () => act(async () => {}))),
    h('main', {}, (message || S.error) && h('p', { class: 'msg', role: 'status' }, message || S.error), view));
}
async function refresh() { try { S = await vk.state(); } catch (e) { message = e.message; } render(); }
vk.onJobs((j) => { jobs = j; if (tab !== 'settings' || selected) render(); });
vk.onChanged(refresh);
refresh();
