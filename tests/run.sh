#!/bin/sh
# Starts the Auth emulator, builds the web app in test mode and runs the e2e test.
set -e
cd "$(dirname "$0")/../apps/web"
export NEXT_PUBLIC_FIREBASE_API_KEY=demo NEXT_PUBLIC_FIREBASE_PROJECT_ID=demo-axion NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=demo-axion.firebaseapp.com
export NEXT_PUBLIC_AUTH_EMULATOR=http://localhost:9099 FIREBASE_AUTH_EMULATOR_HOST=localhost:9099 DATA_DRIVER=memory DEV_ADMIN_EMAIL=admin@example.test SITE_URL=http://localhost:3000
export LAUNCH_PRIVATE_KEY="$(node scripts/keys.mjs | sed -n 's/^LAUNCH_PRIVATE_KEY="\(.*\)"$/\1/p')"
npx next build >/dev/null
npx -y firebase-tools emulators:exec --only auth --config ../../infrastructure/firebase/firebase.json --project demo-axion "sh -c 'node ../../node_modules/next/dist/bin/next start -p 3000 >/tmp/vk-web.log 2>&1 & W=\$!; sleep 4; node ../../tests/e2e.mjs; R=\$?; kill \$W; exit \$R'"
