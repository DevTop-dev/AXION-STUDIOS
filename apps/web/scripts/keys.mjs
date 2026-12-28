import { generateKeyPairSync, createPublicKey } from 'node:crypto';
const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256', privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } });
const jwk = createPublicKey(publicKey).export({ format: "jwk" });
console.log("For the game (C#): X=" + jwk.x + "  Y=" + jwk.y + "\n");
console.log('LAUNCH_PRIVATE_KEY="' + privateKey.trim().replace(/\n/g, '\\n') + '"\n\nPublic key (build this into your games):\n' + publicKey);
