// The same Firebase account as the website. The password is never stored, only the refresh token (encrypted).
function createSession({ getServer, vault }) {
  let cfg, idToken = '', expires = 0;
  const server = () => getServer().replace(/\/+$/, '');
  async function config() {
    if (cfg?.server !== server()) {
      const r = await fetch(`${server()}/api/launcher/config`);
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.apiKey) throw new Error(d.error ?? 'The server cannot be reached.');
      cfg = { ...d, server: server() };
    }
    return cfg;
  }
  async function post(url, body) {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(/INVALID|EMAIL_NOT_FOUND|DISABLED/.test(d.error?.message ?? '') ? 'Wrong email or password, or the session expired.' : d.error?.message ?? 'Sign-in error.'), { status: r.status });
    return d;
  }
  async function login(email, password) {
    const c = await config();
    const d = await post(`${c.authBase}/v1/accounts:signInWithPassword?key=${c.apiKey}`, { email, password, returnSecureToken: true });
    idToken = d.idToken; expires = Date.now() + (d.expiresIn - 60) * 1000;
    vault.write({ refresh: d.refreshToken, server: c.server });
  }
  async function token() {
    if (idToken && Date.now() < expires) return idToken;
    const saved = vault.read();
    if (!saved || saved.server !== server()) throw new Error('Please sign in.');
    const c = await config();
    const d = await post(`${c.tokenBase}/v1/token?key=${c.apiKey}`, { grant_type: 'refresh_token', refresh_token: saved.refresh });
    idToken = d.id_token; expires = Date.now() + (d.expires_in - 60) * 1000;
    vault.write({ refresh: d.refresh_token, server: c.server });
    return idToken;
  }
  async function api(p, method = 'GET', body) {
    const r = await fetch(`${server()}/api/${p}`, { method, headers: { Authorization: `Bearer ${await token()}`, 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error ?? `Server error (${r.status})`);
    return d;
  }
  return { login, api, server, logout() { idToken = ''; expires = 0; vault.write(null); }, hasSaved: () => !!vault.read() };
}
module.exports = { createSession };
