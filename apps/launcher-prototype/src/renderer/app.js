const root = document.getElementById('app');
let S = { settings: {}, installed: {} }, jobs = [], tab = 'library', selected = null, message = '', needCode = false;
// all server text is inserted as textContent (no innerHTML)
function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) { if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else if (v !== false && v != null) el.setAttribute(k, v === true ? '' : v); }
  el.append(...kids.flat(Infinity).filter((x) => x || x === 0));
  return el;
}
const btn = (label, onclick, cls = '') => h('button', { class: cls, onclick }, label);
const act = async (fn, reload = true) => { try { message = ''; await fn(); } catch (e) { message = e.message; } reload ? refresh() : render(); };
const url = (p) => (p ? S.settings.server + p : '');
const mb = (n) => (n / 1048576).toFixed(1) + ' MB';
const img = (src, cls) => (src ? h('img', { src: url(src), class: cls, alt: '' }) : h('div', { class: `${cls} none` }));

const open = (p) => act(() => vk.openLink(p), false);
const state = (g) => (jobs.some((j) => j.id === g.id) ? 'Downloading' : S.installed[g.id] ? 'Installed' : g.status === 'available' ? 'Available' : g.status === 'in_development' ? 'In Development' : 'Coming Soon');
const day = (t) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

function actions(g) {
  const i = S.installed[g.id], j = jobs.find((x) => x.id === g.id);
  if (j) {
    const pct = Math.floor((j.done / (j.total || 1)) * 100);
    const phase = { check: 'Verifying', download: 'Downloading', install: 'Installing' }[j.phase] ?? '';
    return h('div', { class: 'job' },
      h('p', {}, j.status === 'running' ? `${phase} ${pct}%${j.phase === 'download' ? ` (${mb(j.done)} / ${mb(j.total)}, ${mb(j.speed || 0)}/s)` : ''}` : j.status === 'paused' ? 'Paused' : j.status === 'queued' ? 'Queued' : j.error),
      h('progress', { max: 100, value: pct }),
      h('div', { class: 'row' },
        j.status === 'running' || j.status === 'queued' ? btn('Pause', () => act(() => vk.pause(g.id), false)) : btn('Resume', () => act(() => vk.install(g.id, g.title), false), 'primary'),
        btn('Cancel', () => act(() => vk.cancel(g.id), false))));
  }
  const trailer = g.trailer ? btn('Watch trailer', () => open(g.trailer), 'big') : null;
  let main;
  if (!i) main = g.status === 'available' && g.version ? btn(`Install  ${mb(g.size)}`, () => act(() => vk.install(g.id, g.title), false), 'primary big') : h('span', { class: 'soon' }, g.status === 'available' ? 'Not downloadable yet' : state(g));
  else main = g.version && i.version !== g.version ? btn(`Update to ${g.version}`, () => act(() => vk.install(g.id, g.title), false), 'primary big') : btn('Play', () => act(() => vk.launch(g.id, g.version)), 'primary big');
  return h('div', { class: 'row' }, main, trailer);
}
const manage = (g) => S.installed[g.id] && !jobs.some((j) => j.id === g.id) && h('div', { class: 'row' },
  btn('Verify and repair', () => act(async () => { const bad = await vk.repair(g.id); if (bad.length) await vk.install(g.id, g.title); else message = 'All files are fine.'; }, false)),
  btn('Uninstall', () => act(() => vk.uninstall(g.id, g.title))));

// the game's art fills the top of the window; a portrait cover is shown as a poster over its own blurred copy
function hero(g) {
  const art = g.hero || g.screenshots?.[0];
  const facts = [['Genre', g.genre], ['Developer', g.developer], ['Version', S.installed[g.id]?.version ?? g.version], ['Last played', g.lastPlayedAt ? day(g.lastPlayedAt) : '']].filter((f) => f[1]);
  return h('section', { class: art ? 'hero' : 'hero poster' },
    img(art || g.cover, 'backdrop'),
    h('div', { class: 'hero-text' }, h('h1', {}, g.title), g.tagline && h('p', { class: 'tagline' }, g.tagline), actions(g),
      h('dl', {}, facts.map(([k, v]) => h('div', {}, h('dt', {}, k), h('dd', {}, v))))),
    !art && g.cover && img(g.cover, 'art'));
}
const card = (g) => h('button', { class: g.id === selected ? 'card on' : 'card', onclick: () => { selected = g.id; message = ''; render(); document.querySelector('main').scrollTop = 0; } },
  img(g.cover, 'thumb'), h('strong', {}, g.title), h('span', { class: 'dim' }, state(g)));
const shelf = (title, list, empty) => h('section', { class: 'block' }, h('h2', {}, title), list.length ? h('div', { class: 'grid' }, list.map(card)) : h('p', { class: 'dim' }, empty));

function gallery(g) {
  if (!g.screenshots?.length) return null;
  return h('section', { class: 'block' }, h('h2', {}, 'Screenshots'), h('div', { class: 'shots' }, g.screenshots.map((p) =>
    h('button', { class: 'shot', 'aria-label': 'Enlarge screenshot', onclick: () => {
      const box = h('dialog', { class: 'viewer', onclick: () => box.close(), onclose: () => box.remove() }, img(p, 'full'));
      document.body.append(box); box.showModal();
    } }, img(p, 'still')))));
}
function about(g) {
  const req = [['Minimum', g.reqMin], ['Recommended', g.reqRec]].filter((r) => r[1]);
  return h('section', { class: 'block columns' },
    h('div', {}, h('h2', {}, 'About the game'), h('p', { class: 'pre' }, g.description || g.tagline),
      req.length ? h('div', { class: 'req' }, req.map(([k, v]) => h('div', {}, h('h3', {}, k), h('p', { class: 'pre dim' }, v)))) : null, manage(g)),
    h('div', {}, h('h2', {}, 'Patch notes'), g.patchNotes.length ? g.patchNotes.slice(0, 5).map((p) => h('article', {}, h('h3', {}, p.version), h('p', { class: 'pre dim' }, p.changelog))) : h('p', { class: 'dim' }, 'No release yet.')));
}
function newsRow() {
  const news = S.catalog?.news ?? [];
  if (!news.length) return null;
  return h('section', { class: 'block' }, h('h2', {}, 'News from the studio'), h('div', { class: 'news' }, news.map((n) =>
    h('button', { class: 'story', onclick: () => open(`/news/${encodeURIComponent(n.slug)}`) }, n.cover && img(n.cover, 'still'), h('strong', {}, n.title), h('span', { class: 'dim' }, n.excerpt), h('time', { class: 'dim' }, day(n.publishedAt))))));
}
function loginView() {
  const email = h('input', { type: 'email', autocomplete: 'username', required: true }), pass = h('input', { type: 'password', autocomplete: 'current-password', required: true });
  return h('main', { class: 'login' }, h('h1', {}, 'AXION'),
    h('form', { class: 'form', onsubmit: (e) => { e.preventDefault(); act(async () => { needCode = (await vk.login(email.value, pass.value)) === 'code'; }); } },
      h('label', {}, 'Email', email), h('label', {}, 'Password', pass), h('button', { class: 'primary' }, 'Sign in')),
    h('p', { class: 'dim' }, 'Signed up with Google? Set a password on the website under Account, Security.'),
    btn('Create an account on the website', () => act(() => vk.register(), false)), message && h('p', { role: 'status' }, message));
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
  const mine = games.filter((g) => S.installed[g.id] || jobs.some((j) => j.id === g.id));
  const byPlayed = [...mine].sort((a, b) => b.lastPlayedAt - a.lastPlayedAt);
  const sel = games.find((g) => g.id === selected);
  const shown = sel ?? byPlayed[0] ?? games.find((g) => g.featured) ?? games[0];
  const home = shown && [hero(shown), gallery(shown), about(shown)];
  let view;
  if (tab === 'library') view = [home, mine.length > 1 && shelf('Your library', byPlayed, ''), newsRow()];
  else if (tab === 'games') view = sel ? home : [h('div', { class: 'page' }, shelf('All games', games, 'No published games yet.'))];
  else view = h('section', { class: 'form page' }, h('h1', {}, S.catalog?.user.username ?? 'Profile'), img(S.catalog?.user.avatar, 'avatar'), h('p', {}, S.catalog?.user.email ?? ''), btn('Sign out', () => act(() => vk.logout())));
  if (!shown && tab === 'library') view = h('div', { class: 'page' }, h('p', { class: 'dim' }, S.catalog ? 'No published games yet.' : 'The library could not be loaded. Press Check for updates.'), newsRow());
  const top = document.querySelector('main')?.scrollTop ?? 0;
  root.replaceChildren(h('nav', {}, h('strong', {}, 'AXION'),
    [['library', 'Library'], ['games', 'All games'], ['profile', 'Profile']].map(([k, l]) => btn(l, () => { tab = k; selected = null; message = ''; render(); document.querySelector('main').scrollTop = 0; }, tab === k ? 'on' : '')),
    btn('Check for updates', () => act(async () => {}), 'update')),
    h('main', {}, (message || S.error) && h('p', { class: 'msg', role: 'status' }, message || S.error), view));
  document.querySelector('main').scrollTop = top; // download progress re-renders must not jump to the top
}
async function refresh() { try { S = await vk.state(); } catch (e) { message = e.message; } render(); }
vk.onJobs((j) => { jobs = j; render(); });
vk.onChanged(refresh);
refresh();
