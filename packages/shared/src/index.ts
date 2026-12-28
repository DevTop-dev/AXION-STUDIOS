export type Role = 'user' | 'developer' | 'admin' | 'owner';
export type Platform = 'windows' | 'mac';
export const PLATFORM_LABEL: Record<Platform, string> = { windows: 'Windows', mac: 'macOS' };
export const PLATFORMS = Object.keys(PLATFORM_LABEL) as Platform[];
export const isAdmin = (r?: Role) => r === 'admin' || r === 'owner';
export type GameStatus = 'coming_soon' | 'available' | 'in_development';
export type NewsKind = 'news' | 'announcement' | 'update' | 'community';
export type TicketCategory = 'contact' | 'bug' | 'technical' | 'account';
export interface User {
  id: string; email: string; username: string; role: Role; suspended: boolean; createdAt: number;
  avatar?: string; displayName?: string; position?: string; bio?: string; featured?: boolean;
}
export interface Game {
  id: string; slug: string; title: string; tagline: string; description: string; genre: string;
  status: GameStatus; platforms: Platform[]; releaseDate: string; developer: string; cover: string; hero: string;
  screenshots: string[]; trailer: string; reqMin: string; reqRec: string; featured: boolean; published: boolean;
  members: string[]; currentVersion: string; downloads: number; ratingSum: number; ratingCount: number;
  createdAt: number; updatedAt: number;
}
export interface BuildFile { path: string; size: number; sha256: string }
export interface Version {
  id: string; gameId: string; version: string; changelog: string; entry: string;
  files: BuildFile[]; published: boolean; createdAt: number; publishedAt?: number;
}
export interface News {
  id: string; slug: string; title: string; excerpt: string; body: string; cover: string; kind: NewsKind;
  gameId: string; published: boolean; publishedAt: number; authorId: string;
}
export interface Ticket {
  id: string; userId: string; email: string; category: TicketCategory; subject: string;
  status: 'open' | 'answered' | 'closed'; createdAt: number; updatedAt: number;
  messages: { from: 'user' | 'staff'; body: string; at: number }[];
}
export const STATUS_LABEL: Record<GameStatus, string> = { coming_soon: 'Coming Soon', available: 'Available', in_development: 'In Development' };
export const KIND_LABEL: Record<NewsKind, string> = { news: 'News', announcement: 'Announcement', update: 'Update', community: 'Community' };
export const ROLE_LABEL: Record<Role, string> = { user: 'User', developer: 'Game Builder', admin: 'Administrator', owner: 'Owner' };
export const GENRES = ['Action', 'Adventure', 'RPG', 'Shooter', 'Strategy', 'Simulation', 'Horror', 'Racing', 'Puzzle', 'Platformer', 'Survival', 'Sports'];
export const mediaUrl = (p?: string) => (p ? `/api/media/${p.split('/').map(encodeURIComponent).join('/')}` : '');
export const SITE = { name: 'AXION', full: 'AXION STUDIOS', slogan: 'WE CREATE WORLDS.' };
