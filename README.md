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

## Connect Firebase
1. Create a **new** Firebase project. Enable the Email/Password and Google sign-in methods and add your domain to Authorized domains.
2. Create a Firestore database (production mode).
3. Upgrade to the Blaze plan and enable Storage. There is a free allowance; large downloads can cost money, so set a budget alert.
4. Copy `apps/web/.env.example` to `apps/web/.env.local` and fill it in. `npm run keys -w @axion/web` prints the launch key.
5. `cd infrastructure/firebase && npx firebase-tools deploy --only firestore:rules,storage --project PROJECT_ID`
6. Put your domain into `cors.json`, then `gcloud storage buckets update gs://BUCKET --cors-file=cors.json`
7. Register on the site, verify your email, then from `apps/web`: `node --env-file=.env.local scripts/make-admin.mjs you@example.com` (makes you OWNER).

Vercel: set Root Directory to `apps/web` and add the same environment variables.
