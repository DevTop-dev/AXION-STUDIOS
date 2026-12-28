// In-memory data store: for tests and local trials only (with the Auth emulator).
import type { Store, Blobs, Doc } from './store.ts';

export function memoryStore(): Store {
  const data = new Map<string, Map<string, Doc>>();
  const col = (c: string) => data.get(c) ?? data.set(c, new Map()).get(c)!;
  const must = (c: string, id: string) => { const d = col(c).get(id); if (!d) throw new Error('not found'); return d; };
  return {
    async get<T>(c: string, id: string) { const d = col(c).get(id); return d ? (structuredClone({ ...d, id }) as T) : null; },
    async list<T>(c: string, where: Doc = {}) {
      return [...col(c)].filter(([, d]) => Object.entries(where).every(([k, v]) => d[k] === v)).map(([id, d]) => structuredClone({ ...d, id }) as T);
    },
    async set(c, id, d) { col(c).set(id, structuredClone(d)); },
    async create(c, id, d) { if (col(c).has(id)) throw new Error('exists'); col(c).set(id, structuredClone(d)); },
    async update(c, id, p) { Object.assign(must(c, id), structuredClone(p)); },
    async increment(c, id, f) { const d = must(c, id); for (const [k, n] of Object.entries(f)) d[k] = (d[k] ?? 0) + n; },
    async remove(c, id) { col(c).delete(id); },
  };
}
export const memoryFiles = new Map<string, Uint8Array>();
export function memoryBlobs(base: string): Blobs {
  const url = (p: string) => `${base}/api/dev-blob?p=${encodeURIComponent(p)}`;
  return {
    uploadUrl: async (p) => url(p),
    downloadUrl: async (p) => url(p),
    size: async (p) => memoryFiles.get(p)?.byteLength ?? null,
    async removePrefix(prefix) { for (const k of memoryFiles.keys()) if (k.startsWith(prefix)) memoryFiles.delete(k); },
  };
}
