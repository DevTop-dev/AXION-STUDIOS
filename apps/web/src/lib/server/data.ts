// Data for public pages. Without a backend we return empty lists and the UI says so.
import { backend, isConfigured } from './context';
import * as S from './services';
import type { Store } from './store';
import { withDefaults } from '@/lib/types';
export async function read<T>(fn: (s: Store) => Promise<T>, empty: T): Promise<T> {
  if (!isConfigured()) return empty;
  try { return await fn(backend().store); } catch (e) { console.error(e); return empty; }
}
export const content = async () => withDefaults((await read((s) => s.get<Record<string, string>>('content', 'site'), null)) ?? {});
export const games = () => read((store) => S.listGames({ store }), []);
export const news = () => read((store) => S.listNews(store), []);
export const team = () => read((store) => S.team(store), []);
export const stats = () => read((store) => S.stats(store), null);
