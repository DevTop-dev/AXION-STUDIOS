// Appoint the platform owner: node --env-file=.env.local scripts/make-admin.mjs you@example.com
import { cert, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
const email = process.argv[2];
if (!email) throw new Error('Provide the email address.');
const sa = process.env.FIREBASE_SERVICE_ACCOUNT;
initializeApp({ projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID, ...(sa ? { credential: cert(JSON.parse(sa)) } : {}) });
const u = await getAuth().getUserByEmail(email);
await getFirestore().collection('users').doc(u.uid).update({ role: 'owner' });
console.log(email, '→ owner');
