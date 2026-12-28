import type { Store, Blobs } from './store';
import { firestoreStore } from './firebase';
import { s3Blobs } from './s3';
import { memoryStore, memoryBlobs } from './memory.ts';

/** Memory mode can only be enabled with a "demo-" project and a running Auth emulator. */
export const isMemory = () => process.env.DATA_DRIVER === 'memory' && !!process.env.FIREBASE_AUTH_EMULATOR_HOST
  && !!process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.startsWith('demo-');
export const isConfigured = () => isMemory() || !!(process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID && process.env.FIREBASE_SERVICE_ACCOUNT);

const g = globalThis as unknown as { __vk?: { store: Store; blobs: Blobs } };
export function backend() {
  g.__vk ??= isMemory()
    ? { store: memoryStore(), blobs: memoryBlobs(process.env.SITE_URL ?? 'http://localhost:3000') }
    : { store: firestoreStore(), blobs: s3Blobs() };
  return g.__vk;
}
