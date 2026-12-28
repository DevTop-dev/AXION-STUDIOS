const { app, BrowserWindow, ipcMain, safeStorage, dialog, Notification, shell } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { createEngine } = require('./engine');
const { createSession } = require('./session');

if (!app.requestSingleInstanceLock()) app.quit();
app.setAsDefaultProtocolClient('axion');
let win;

app.whenReady().then(() => {
  const data = app.getPath('userData');
  const defaults = { server: require('../config.json').server, libraryDir: path.join(data, 'games'), autoUpdate: true };
  const settingsFile = path.join(data, 'settings.json');
  let settings; try { settings = { ...defaults, ...JSON.parse(fs.readFileSync(settingsFile, 'utf8')) }; } catch { settings = defaults; }

  const sessionFile = path.join(data, 'session.bin');
  let memory = null; // without OS encryption the token is never written to disk
  const vault = {
    read() { try { return safeStorage.isEncryptionAvailable() ? JSON.parse(safeStorage.decryptString(fs.readFileSync(sessionFile))) : memory; } catch { return memory; } },
    write(v) { memory = v; if (!v) return fs.rmSync(sessionFile, { force: true }); if (safeStorage.isEncryptionAvailable()) fs.writeFileSync(sessionFile, safeStorage.encryptString(JSON.stringify(v))); },
  };
  const session = createSession({ getServer: () => settings.server, vault });
  const engine = () => createEngine({ stateDir: data, libraryDir: settings.libraryDir, api: session.api });

  // one download at a time, the rest wait in a queue
  const jobs = new Map(); let active = null;
  const send = () => win?.webContents.send('jobs', [...jobs.values()].map(({ controller, ...j }) => j));
  async function pump() {
    if (active) return;
    const job = [...jobs.values()].find((j) => j.status === 'queued');
    if (!job) return;
    active = job; job.status = 'running'; job.controller = new AbortController(); send();
    let last = 0, lastBytes = 0;
    try {
      await engine().install(job.id, job.title, job.controller.signal, (p) => {
        Object.assign(job, p);
        const now = Date.now();
        if (now - last > 300) { if (p.phase === 'download') { job.speed = last ? Math.max(0, (p.done - lastBytes) / ((now - last) / 1000)) : 0; lastBytes = p.done; } last = now; send(); }
      });
      jobs.delete(job.id);
      if (Notification.isSupported()) new Notification({ title: job.title, body: 'Installed and ready to play.' }).show();
    } catch (e) {
      if (job.controller.signal.aborted) job.status = 'paused'; else { job.status = 'error'; job.error = e.message; }
    }
    active = null; send(); win?.webContents.send('changed'); pump();
  }
  const enqueue = (id, title) => { if (jobs.get(id)?.status === 'running') return; jobs.set(id, { id, title, status: 'queued', phase: 'check', done: 0, total: 1 }); send(); pump(); };

  const handlers = {
    state: async () => {
      const base = { settings, installed: engine().installed(), signedIn: session.hasSaved() };
      if (!base.signedIn) return base;
      try {
        const catalog = await session.api(`launcher/catalog${process.platform === 'darwin' ? '/mac' : ''}`);
        if (settings.autoUpdate) for (const g of catalog.games) { const i = base.installed[g.id]; if (i && g.version && i.version !== g.version && g.status === 'available' && !jobs.has(g.id)) enqueue(g.id, g.title); }
        return { ...base, catalog };
      } catch (e) { return { ...base, error: e.message }; }
    },
    login: async (email, password) => {
      await session.login(email, password);
      if (!(await session.api('me')).codeRequired) return 'ok';
      await session.api('auth/code', 'POST'); return 'code';
    },
    verifyCode: async (code) => { await session.api('auth/code/verify', 'POST', { code }); },
    logout: async () => { for (const j of jobs.values()) j.controller?.abort(); jobs.clear(); session.logout(); },
    install: async (id, title) => enqueue(id, title),
    pause: async (id) => { const j = jobs.get(id); if (!j) return; if (j.status === 'running') j.controller.abort(); else j.status = 'paused'; send(); },
    cancel: async (id) => { jobs.get(id)?.controller?.abort(); jobs.delete(id); send(); },
    uninstall: async (id, title) => {
      if (jobs.get(id)?.status === 'running') throw new Error('Stop the download first.');
      const r = await dialog.showMessageBox(win, { type: 'warning', buttons: ['Cancel', 'Uninstall'], defaultId: 0, cancelId: 0, message: `Uninstall ${title}?`, detail: 'The game folder will be deleted.' });
      if (r.response === 1) { jobs.delete(id); await engine().uninstall(id); }
    },
    repair: async (id) => engine().verify(id),
    launch: async (id, version) => engine().launch(id, version),
    register: async () => shell.openExternal(`${session.server()}/signup`),
    chooseDir: async () => { const r = await dialog.showOpenDialog(win, { properties: ['openDirectory', 'createDirectory'] }); return r.canceled ? null : path.join(r.filePaths[0], 'AxionGames'); },
    saveSettings: async (patch) => {
      const url = new URL(String(patch.server ?? settings.server));
      if (url.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(url.hostname)) throw new Error('The server address must use https.');
      settings = { ...settings, server: url.origin, libraryDir: String(patch.libraryDir ?? settings.libraryDir), autoUpdate: !!(patch.autoUpdate ?? settings.autoUpdate) };
      fs.writeFileSync(settingsFile, JSON.stringify(settings, null, 2));
    },
  };
  for (const [name, fn] of Object.entries(handlers)) ipcMain.handle(name, async (_e, ...args) => { try { return { ok: await fn(...args) }; } catch (e) { return { error: e.message }; } });

  win = new BrowserWindow({ width: 1180, height: 760, minWidth: 900, minHeight: 600, backgroundColor: '#08080a', autoHideMenuBar: true, title: 'AXION Launcher',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false } });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.loadFile(path.join(__dirname, 'renderer/index.html'));
  app.on('second-instance', () => { win.restore(); win.focus(); });
  setInterval(() => win?.webContents.send('changed'), 10 * 60_000); // check for updates
});
app.on('window-all-closed', () => app.quit());
