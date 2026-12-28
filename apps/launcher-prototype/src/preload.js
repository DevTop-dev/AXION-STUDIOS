const { contextBridge, ipcRenderer } = require('electron');
const names = ['state', 'login', 'verifyCode', 'logout', 'install', 'pause', 'cancel', 'uninstall', 'repair', 'launch', 'register', 'chooseDir', 'saveSettings'];
const api = Object.fromEntries(names.map((n) => [n, async (...a) => { const r = await ipcRenderer.invoke(n, ...a); if (r.error) throw new Error(r.error); return r.ok; }]));
api.onJobs = (fn) => ipcRenderer.on('jobs', (_e, j) => fn(j));
api.onChanged = (fn) => ipcRenderer.on('changed', () => fn());
contextBridge.exposeInMainWorld('vk', api);
