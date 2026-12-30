export type Role = 'user' | 'developer' | 'admin' | 'owner';
export type Platform = 'windows' | 'mac';
export const PLATFORM_LABEL: Record<Platform, string> = { windows: 'Windows', mac: 'macOS' };
export const PLATFORMS = Object.keys(PLATFORM_LABEL) as Platform[];
export const isAdmin = (r?: Role) => r === 'admin' || r === 'owner';
export type GameStatus = 'coming_soon' | 'available' | 'in_development';
export type NewsKind = 'news' | 'announcement' | 'update' | 'community';
/** Who may see and download a game. Admins and the project's own members always can. */
export type Visibility = 'everyone' | 'users' | 'builders' | 'admins' | 'people';
export const VISIBILITY_LABEL: Record<Visibility, string> = { everyone: 'Everyone', users: 'Signed-in users', builders: 'Game Builders only', admins: 'Administrators only', people: 'Only the people listed' };
export type TicketCategory = 'contact' | 'bug' | 'technical' | 'account';
export interface User {
  id: string; email: string; username: string; role: Role; suspended: boolean; createdAt: number;
  avatar?: string; displayName?: string; position?: string; bio?: string; featured?: boolean; newsletter?: boolean;
}
export interface Game {
  id: string; slug: string; title: string; tagline: string; description: string; genre: string;
  status: GameStatus; platforms: Platform[]; releaseDate: string; developer: string; cover: string; hero: string;
  screenshots: string[]; trailer: string; reqMin: string; reqRec: string; featured: boolean; published: boolean;
  visibility?: Visibility; viewers?: string[];
  members: string[]; video?: string; studioRating?: number; currentVersion: string; downloads: number; ratingSum: number; ratingCount: number;
  createdAt: number; updatedAt: number;
}
export interface BuildFile { path: string; size: number; sha256: string }
export interface Version {
  id: string; gameId: string; version: string; changelog: string; entry: string;
  /** Builds uploaded before macOS support have no value and are Windows builds. */
  platform?: Platform;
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
/** A world made in AXION Builder and sent in. */
export interface World { id: string; name: string; author: string; data: string; pieces: number; createdAt: number }
export const SITE = { name: 'AXION', full: 'AXION STUDIOS', slogan: 'WE CREATE WORLDS.' };

/** Every public text the admin can rewrite. key: [label in the dashboard, default text] */
export const CONTENT = {
  'nav.home': ['Menu: Home', 'Home'], 'nav.games': ['Menu: Games', 'Games'], 'nav.news': ['Menu: News', 'News'], 'nav.studio': ['Menu: Our Studio', 'Our Studio'],
  'nav.team': ['Menu: Team', 'Team'], 'nav.support': ['Menu: Support', 'Support'], 'nav.launcher': ['Launcher button', 'Get the launcher'],
  'home.title': ['Home: headline (when no game is featured)', 'We create worlds.'],
  'home.intro': ['Home: intro', 'AXION STUDIOS is an independent game development company building for Windows and macOS.'],
  'home.aboutTitle': ['Home: about heading', 'About the studio'],
  'home.about': ['Home: about text', 'AXION is an independent game development studio. We build for Windows and macOS, with no mobile or console releases.'],
  'home.about2': ['Home: about text 2', 'Our games come through our own launcher: one account, one library, automatic updates.'],
  'home.newsTitle': ['Home: news heading', 'News and announcements'], 'home.teamTitle': ['Home: team heading', 'Our development team'],
  'games.title': ['Games page: heading', 'Games'], 'games.intro': ['Games page: intro', 'All our games in one place, for Windows and macOS.'],
  'news.title': ['News page: heading', 'News'], 'news.intro': ['News page: intro', 'Announcements, game updates and community news.'],
  'team.title': ['Team page: heading', 'Our Team'], 'team.intro': ['Team page: intro', 'The people who make the games.'],
  'studio.title': ['Studio: heading', 'Our Studio'], 'studio.intro': ['Studio: intro', 'An independent studio with its own games and its own platform.'],
  'studio.doTitle': ['Studio: first heading', 'What we do'], 'studio.do': ['Studio: first text', 'We develop for Windows and macOS. No mobile, tablet or console games.'],
  'studio.releaseTitle': ['Studio: second heading', 'How we release'],
  'studio.release': ['Studio: second text', 'All our games are available in the AXION Launcher. It verifies files, downloads only changes on update, and uses the same account as the website.'],
  'support.title': ['Support: heading', 'Support Center'], 'support.intro': ['Support: intro', 'Common questions, and if those do not help, write to us.'],
  'support.faq': ['Support: FAQ (question, new line, answer; empty line between)', 'How do I play a game?\nDownload the AXION Launcher from the download page, sign in with your website account, install the game, then press Play.\n\nWhy do I need to verify my email?\nDownloads, reviews and the wishlist need a verified address. Click the link in the email we sent you.\n\nThe email never arrived.\nCheck your spam folder, or resend it from your Account page.\n\nMy download stopped.\nThe launcher continues where it left off. You can also use the Pause and Resume buttons.\n\nDo the games run on phones or consoles?\nNo. We develop for Windows and macOS only.'],
  'download.title': ['Download: heading', 'AXION Launcher'], 'download.intro': ['Download: intro', 'One account and one library for every AXION game on Windows and macOS.'],
  'footer.slogan': ['Footer: slogan', 'WE CREATE WORLDS.'], 'footer.note': ['Footer: note', 'Games for Windows and macOS.'],
} as const satisfies Record<string, readonly [string, string]>;
export type ContentKey = keyof typeof CONTENT;
export type Content = Record<ContentKey, string>;
export const withDefaults = (saved: Partial<Record<string, string>> = {}) =>
  Object.fromEntries(Object.entries(CONTENT).map(([k, [, d]]) => [k, saved[k] || d])) as Content;
