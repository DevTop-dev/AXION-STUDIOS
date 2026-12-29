// File storage on any S3-compatible bucket (Cloudflare R2 or Backblaze B2). The bucket stays private.
import { AwsClient } from 'aws4fetch';
import type { Blobs } from './store.ts';

export const storageReady = () => !!(process.env.S3_ENDPOINT && process.env.S3_BUCKET && process.env.S3_KEY_ID && process.env.S3_SECRET);
function s3() {
  if (!storageReady()) throw new Error('File storage is not configured.');
  const endpoint = process.env.S3_ENDPOINT!.replace(/\/$/, '').replace(/^(?!https?:)/, 'https://');
  const region = process.env.S3_REGION ?? endpoint.match(/s3\.([a-z0-9-]+)\./)?.[1] ?? 'us-east-1';
  const client = new AwsClient({ accessKeyId: process.env.S3_KEY_ID!, secretAccessKey: process.env.S3_SECRET!, service: 's3', region });
  const bucket = `${endpoint}/${process.env.S3_BUCKET}`;
  const object = (p: string) => `${bucket}/${p.split('/').map(encodeURIComponent).join('/')}`;
  return { client, bucket, object };
}
const signed = async (method: string, path: string) => {
  const { client, object } = s3();
  const url = new URL(object(path)); url.searchParams.set('X-Amz-Expires', '3600');
  return (await client.sign(url.toString(), { method, aws: { signQuery: true } })).url;
};
const must = async (r: Response) => { if (!r.ok) throw new Error(`Storage error ${r.status}: ${await r.text()}`); return r; };
const unxml = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');

export const s3Blobs = (): Blobs => ({
  uploadUrl: (p) => signed('PUT', p),
  downloadUrl: (p) => signed('GET', p),
  // Read the size from the bucket listing: a HEAD response can arrive without content-length.
  async size(p) {
    const { client, bucket } = s3();
    const q = new URLSearchParams({ 'list-type': '2', prefix: p });
    const xml = await (await must(await client.fetch(`${bucket}?${q}`))).text();
    for (const [, item] of xml.matchAll(/<Contents>([\s\S]*?)<\/Contents>/g)) {
      if (unxml(item!.match(/<Key>([^<]*)<\/Key>/)?.[1] ?? '') === p) return Number(item!.match(/<Size>(\d+)<\/Size>/)?.[1]);
    }
    return null;
  },
  // Backblaze only hides a file on a plain DELETE and it keeps taking up space, so every stored version is deleted.
  async removePrefix(prefix) {
    const { client, bucket, object } = s3();
    // Cloudflare R2 keeps no old versions and cannot list them: list the objects and delete those.
    if (bucket.includes('.r2.cloudflarestorage.com')) {
      let token = '';
      do {
        const q = new URLSearchParams({ 'list-type': '2', prefix, ...(token ? { 'continuation-token': token } : {}) });
        const xml = await (await must(await client.fetch(`${bucket}?${q}`))).text();
        for (const [, k] of xml.matchAll(/<Key>([^<]*)<\/Key>/g)) await must(await client.fetch(object(unxml(k!)), { method: 'DELETE' }));
        token = /<IsTruncated>true</.test(xml) ? unxml(xml.match(/<NextContinuationToken>([^<]*)</)?.[1] ?? '') : '';
      } while (token);
      return;
    }
    let key = '', version = '';
    do {
      const q = new URLSearchParams({ versions: '', prefix, ...(key ? { 'key-marker': key, 'version-id-marker': version } : {}) });
      const xml = await (await must(await client.fetch(`${bucket}?${q}`))).text();
      for (const [, , item] of xml.matchAll(/<(Version|DeleteMarker)>([\s\S]*?)<\/\1>/g)) {
        const k = unxml(item!.match(/<Key>([^<]*)<\/Key>/)![1]!);
        const id = unxml(item!.match(/<VersionId>([^<]*)<\/VersionId>/)![1]!);
        await must(await client.fetch(`${object(k)}?${new URLSearchParams({ versionId: id })}`, { method: 'DELETE' }));
      }
      const more = /<IsTruncated>true</.test(xml);
      key = more ? unxml(xml.match(/<NextKeyMarker>([^<]*)</)?.[1] ?? '') : '';
      version = more ? unxml(xml.match(/<NextVersionIdMarker>([^<]*)</)?.[1] ?? '') : '';
    } while (key);
  },
});
/** Lets browsers on the site upload straight to the bucket. */
export async function setCors(origin: string) {
  const { client, bucket } = s3();
  const body = `<CORSConfiguration><CORSRule><AllowedOrigin>${origin}</AllowedOrigin><AllowedMethod>GET</AllowedMethod><AllowedMethod>PUT</AllowedMethod><AllowedMethod>HEAD</AllowedMethod><AllowedHeader>*</AllowedHeader><MaxAgeSeconds>3600</MaxAgeSeconds></CORSRule></CORSConfiguration>`;
  const { createHash } = await import('node:crypto');
  await must(await client.fetch(`${bucket}?cors`, { method: 'PUT', body, headers: { 'Content-MD5': createHash('md5').update(body).digest('base64'), 'Content-Type': 'application/xml' } }));
}
