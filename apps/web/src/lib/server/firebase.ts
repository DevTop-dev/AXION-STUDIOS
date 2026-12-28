import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, FieldValue, type Query } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import type { Store, Blobs, Doc } from './store';

export function adminApp() {
  if (getApps().length) return getApps()[0]!;
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  const sa = process.env.FIREBASE_SERVICE_ACCOUNT;
  return initializeApp({ projectId, storageBucket: process.env.FIREBASE_STORAGE_BUCKET, ...(sa ? { credential: cert(JSON.parse(sa)) } : {}) });
}
export const adminAuth = () => getAuth(adminApp());

export const firestoreStore = (): Store => {
  const db = () => getFirestore(adminApp());
  const ref = (c: string, id: string) => db().collection(c).doc(id);
  return {
    async get<T>(c: string, id: string) { const s = await ref(c, id).get(); return s.exists ? ({ ...s.data(), id } as T) : null; },
    async list<T>(c: string, where: Doc = {}) {
      let q: Query = db().collection(c);
      for (const [k, v] of Object.entries(where)) q = q.where(k, '==', v);
      return (await q.get()).docs.map((d) => ({ ...d.data(), id: d.id }) as T);
    },
    async set(c, id, d) { await ref(c, id).set(d); },
    async create(c, id, d) { await ref(c, id).create(d); },
    async update(c, id, p) { await ref(c, id).update(p); },
    async increment(c, id, f) { await ref(c, id).update(Object.fromEntries(Object.entries(f).map(([k, n]) => [k, FieldValue.increment(n)]))); },
    async remove(c, id) { await ref(c, id).delete(); },
  };
};
export const firebaseBlobs = (): Blobs => {
  const bucket = () => getStorage(adminApp()).bucket();
  const sign = async (path: string, action: 'read' | 'write', contentType?: string) =>
    (await bucket().file(path).getSignedUrl({ version: 'v4', action, expires: Date.now() + 3600_000, contentType }))[0];
  return {
    uploadUrl: (p, t) => sign(p, 'write', t),
    downloadUrl: (p) => sign(p, 'read'),
    async size(p) { try { const [m] = await bucket().file(p).getMetadata(); return Number(m.size); } catch { return null; } },
    async removePrefix(prefix) { await bucket().deleteFiles({ prefix }); },
  };
};
