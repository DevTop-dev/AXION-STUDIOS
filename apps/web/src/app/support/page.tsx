import * as data from '@/lib/server/data';
import { Head } from '@/components/Shared';
import TicketForm from './TicketForm';
export const metadata = { title: 'Support' };
export default async function Support() {
  const t = await data.content();
  const faq = t['support.faq'].split(/\r?\n\s*\r?\n/).map((x) => x.trim().split(/\r?\n/)).filter((x) => x[0]);
  return <><Head title={t['support.title']}>{t['support.intro']}</Head>
    <div className="wrap split section"><div><h2>FAQ</h2>{faq.map(([q, ...a]) => <details key={q}><summary>{q}</summary><p>{a.join(' ')}</p></details>)}</div><div id="form"><h2>Send us a message</h2><TicketForm /></div></div></>;
}
