// Outgoing email through Resend. In test mode messages are collected in memory instead.
import { createHmac, createHash } from 'node:crypto';

export type Mail = { from: 'support' | 'news'; to: string; subject: string; text: string; link?: { label: string; url: string }; image?: string; unsubscribe?: string };
export const outbox: Mail[] = [];
const memory = () => process.env.DATA_DRIVER === 'memory' && !!process.env.FIREBASE_AUTH_EMULATOR_HOST;
export const mailReady = () => memory() || !!process.env.RESEND_API_KEY;
export const siteUrl = () => (process.env.SITE_URL ?? 'http://localhost:3000').replace(/\/$/, '');
export const supportAddress = () => process.env.MAIL_SUPPORT ?? 'support@zehuy.bid';
export const newsAddress = () => process.env.MAIL_NEWS ?? 'axionstudios@zehuy.bid';
export const secret = () => createHash('sha256').update(process.env.MAIL_SECRET ?? process.env.FIREBASE_SERVICE_ACCOUNT ?? 'local-test').digest();
export const unsubscribeToken = (uid: string) => createHmac('sha256', secret()).update(`unsubscribe:${uid}`).digest('base64url');

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
function payload(m: Mail) {
  const p = (t: string) => `<p style="margin:0 0 16px;white-space:pre-wrap">${esc(t)}</p>`;
  const html = `<div style="background:#0b0c0e;padding:32px 16px"><div style="max-width:560px;margin:auto;background:#15171a;color:#e8e9eb;padding:32px;font:16px/1.6 Arial,sans-serif;border:1px solid #2a2d31">
<p style="margin:0 0 24px;font-size:20px;font-weight:bold;letter-spacing:2px"><img src="${siteUrl()}/logo.png" alt="" width="40" height="40" style="vertical-align:middle;margin-right:12px">AXION STUDIOS</p>${m.image ? `<img src="${esc(m.image)}" alt="" style="width:100%;margin:0 0 16px">` : ''}
${m.text.split(/\n{2,}/).map(p).join('')}${m.link ? `<p><a href="${esc(m.link.url)}" style="background:#e8e9eb;color:#0b0c0e;padding:12px 20px;text-decoration:none;font-weight:bold">${esc(m.link.label)}</a></p>` : ''}
${m.unsubscribe ? `<p style="margin-top:32px;font-size:13px"><a href="${esc(m.unsubscribe)}" style="color:#9aa0a6">Unsubscribe from these emails</a></p>` : ''}</div></div>`;
  const address = m.from === 'support' ? supportAddress() : newsAddress();
  return { from: `${m.from === 'support' ? 'AXION Support' : 'AXION STUDIOS'} <${address}>`, to: [m.to], reply_to: address, subject: m.subject, html,
    text: [m.text, m.link && `${m.link.label}: ${m.link.url}`, m.unsubscribe && `Unsubscribe: ${m.unsubscribe}`].filter(Boolean).join('\n\n'),
    ...(m.unsubscribe ? { headers: { 'List-Unsubscribe': `<${m.unsubscribe}>` } } : {}) };
}
export async function sendMail(mails: Mail[]) {
  if (!mails.length) return;
  if (memory()) { outbox.push(...mails); return; }
  if (!process.env.RESEND_API_KEY) throw new Error('Email is not configured.');
  for (let i = 0; i < mails.length; i += 100) {
    const r = await fetch('https://api.resend.com/emails/batch', { method: 'POST', headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify(mails.slice(i, i + 100).map(payload)) });
    if (!r.ok) throw new Error(`Email was not sent (${r.status}): ${await r.text()}`);
  }
}
