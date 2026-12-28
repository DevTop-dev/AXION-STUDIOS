'use client';
import { initializeApp, getApps } from 'firebase/app';
import { getAuth, connectAuthEmulator, onAuthStateChanged, sendEmailVerification, type Auth } from 'firebase/auth';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { User } from './types';

const cfg = { apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY, authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN, projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID };
export const configured = !!(cfg.apiKey && cfg.projectId);
let auth: Auth | null = null;
export function fbAuth() {
  if (!configured) throw new Error('The backend is not connected yet.');
  if (!auth) {
    auth = getAuth(getApps()[0] ?? initializeApp(cfg));
    auth.languageCode = 'en';
    const emu = process.env.NEXT_PUBLIC_AUTH_EMULATOR;
    if (emu) connectAuthEmulator(auth, emu, { disableWarnings: true });
  }
  return auth;
}
export async function api<T = any>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const token = configured ? await fbAuth().currentUser?.getIdToken() : undefined;
  const r = await fetch(`/api/${path}`, { method, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error ?? `Error (${r.status})`);
  return data as T;
}
export async function uploadImage(file: File, scope: 'avatar' | 'news' | 'game', gameId?: string) {
  const video = file.type.startsWith('video/');
  if (file.size > (video ? 200 : 8) * 1024 * 1024) throw new Error(video ? 'Videos can be at most 200 MB.' : 'Images can be at most 8 MB.');
  const { path, url } = await api('uploads', 'POST', { scope, gameId, contentType: file.type });
  const r = await fetch(url, { method: 'PUT', headers: { 'Content-Type': file.type }, body: file });
  if (!r.ok) throw new Error('Upload failed.');
  return path as string;
}
type Session = { ready: boolean; signedIn: boolean; verified: boolean; codeRequired: boolean; mail: boolean; user: User | null; refresh: () => Promise<void> };
const Ctx = createContext<Session>({ ready: false, signedIn: false, verified: false, codeRequired: false, mail: false, user: null, refresh: async () => {} });
export const useSession = () => useContext(Ctx);
export function SessionProvider({ children }: { children: ReactNode }) {
  const [s, set] = useState({ ready: false, signedIn: false, verified: false, codeRequired: false, mail: false, user: null as User | null });
  const off = { ready: true, signedIn: false, verified: false, codeRequired: false, mail: false, user: null };
  const refresh = useCallback(async () => {
    if (!configured || !fbAuth().currentUser) return set(off);
    try {
      const me = await api<{ user: User | null; verified: boolean; codeRequired: boolean; mail: boolean }>('me');
      set({ ready: true, signedIn: true, verified: me.verified, codeRequired: me.codeRequired, mail: me.mail, user: me.user });
    } catch { set(off); }
  }, []);
  useEffect(() => { if (!configured) { refresh(); return; } return onAuthStateChanged(fbAuth(), () => { refresh(); }); }, [refresh]);
  return <Ctx.Provider value={{ ...s, refresh }}>{children}</Ctx.Provider>;
}
/** Uses our own sender when email is set up, Firebase's otherwise. */
export async function verifyEmail() {
  const { mail } = await api<{ mail: boolean }>('me');
  if (mail) await api('auth/verify-email', 'POST'); else await sendEmailVerification(fbAuth().currentUser!);
}
/** Shared form feedback. */
export function useAction() {
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<string | void>) => {
    setBusy(true); setMsg(null);
    try { const t = await fn(); if (t) setMsg({ ok: true, text: t }); }
    catch (e: any) { setMsg({ ok: false, text: authError(e) }); }
    finally { setBusy(false); }
  };
  const note = msg && <p role="status" className={msg.ok ? 'note ok' : 'note err'}>{msg.text}</p>;
  return { busy, run, note };
}
const AUTH_ERRORS: Record<string, string> = {
  'auth/popup-closed-by-user': 'Google sign-in was cancelled.', 'auth/popup-blocked': 'Your browser blocked the Google window. Allow pop-ups and try again.',
  'auth/unauthorized-domain': 'This domain is not yet authorised in Firebase.', 'auth/operation-not-allowed': 'This sign-in method is not enabled in Firebase.',
  'auth/invalid-credential': 'Wrong email or password.', 'auth/email-already-in-use': 'An account with this email already exists.',
  'auth/weak-password': 'The password needs at least 8 characters.', 'auth/too-many-requests': 'Too many attempts, wait a moment.',
  'auth/invalid-email': 'Invalid email address.', 'auth/wrong-password': 'Current password is wrong.',
};
const authError = (e: any) => AUTH_ERRORS[e?.code] ?? e?.message ?? 'Unknown error.';
export const form = (e: React.FormEvent<HTMLFormElement>) => { e.preventDefault(); return Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>; };
