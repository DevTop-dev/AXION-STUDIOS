import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, FieldValue, type Query } from 'firebase-admin/firestore';
import type { Store, Doc } from './store';

export function adminApp() {
  if (getApps().length) return getApps()[0]!;
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  const sa = process.env.FIREBASE_SERVICE_ACCOUNT;
  return initializeApp({ projectId, ...(sa ? { credential: cert(JSON.parse(sa)) } : {}) });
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
