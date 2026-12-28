# AXION STUDIOS platform
WE CREATE WORLDS.

```
apps/web                  Website, account system, admin and developer dashboards, API (Next.js)
apps/launcher-prototype   Electron prototype of the launcher; to be replaced by Tauri 2 (Phase 4)
packages/shared           Types, roles, platforms shared between apps
infrastructure/firebase   Security rules, CORS, emulator config
tests                     End-to-end test
docs                      Architecture, launch ticket example
```

## Run and test
Node 22+.
```
npm install
npm run dev          # website (needs apps/web/.env.local, see .env.example)
npm test             # e2e test with the Firebase Auth emulator and an in-memory store
```

## Setup (all on free plans)
1. **Firebase** (Spark): enable Email/Password and Google, create Firestore, add the site domain under Authorized domains. Set `NEXT_PUBLIC_FIREBASE_API_KEY`, `_AUTH_DOMAIN`, `_PROJECT_ID` and the secret `FIREBASE_SERVICE_ACCOUNT`.
2. **Email** (Resend free: 100 a day): verify the domain, set `RESEND_API_KEY`. Forward `support@` and `axionstudios@` to your inbox with their own Cloudflare Email Routing rules.
3. **Files** (Backblaze B2 free: 10 GB): create a private bucket and an application key that may change bucket settings. Set `S3_ENDPOINT`, `S3_BUCKET`, `S3_KEY_ID`, `S3_SECRET`, then press Allow uploads in Admin, Setup.
4. The account with `OWNER_EMAIL` becomes OWNER once its address is verified.

Vercel: Root Directory `apps/web`, same environment variables.
