# Architecture

## Current
- **Web** (Next.js, TypeScript): public pages are server-rendered; account and dashboard pages call `/api/*`.
- **API**: route handlers inside the web app. All rules live in `apps/web/src/lib/server/services.ts`.
- **Data**: Firestore behind the `Store` interface, files in an S3-compatible bucket (Backblaze B2) behind `Blobs`, email through Resend. Clients never access either directly; rules deny everything.
- **Auth**: Firebase Authentication (email/password and Google, password hashing, email verification, reset, sessions). ID tokens are verified on every request.
- **Roles**: owner > admin > developer > user. Only the owner changes the owner or grants admin.
- **Distribution**: per-file SHA-256 manifest, short-lived signed URLs, ES256 launch ticket checked by the game.

## Gap against the master specification
| Item | Specification | Today | Phase |
|---|---|---|---|
| Database | PostgreSQL + Prisma | Firestore | 2, **decision needed** |
| API | Separate Node.js service | Inside Next.js | 2 |
| Styling | Tailwind CSS | Hand-written CSS design system | open |
| Rate limiting | All of the API | Support tickets only | 2 |
| Developer download statistics | Required | Public total per game only | 3 |
| Team visibility switch | "when enabled" | Every staff account is listed | 3 |
| Launcher | Tauri 2 + Rust, Windows and macOS | Electron prototype, Windows | 4 |
| Builds per platform | Windows and macOS | One build per version | 5 |
| Signed manifests and launcher updates | Required | Not yet | 5 |
| Installers, code signing, notarisation | Required | Not yet | 4-6 |

## Decision: Firebase
The owner chose Firebase (Authentication with email/password and Google, Firestore) over the specification's PostgreSQL. Files are on Backblaze B2 because Firebase Storage needs the paid plan.

## Target layout
`apps/web`, `apps/api`, `apps/launcher` (Tauri), `packages/shared`, `infrastructure`.
