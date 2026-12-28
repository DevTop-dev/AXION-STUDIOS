import Link from 'next/link';
import * as data from '@/lib/server/data';
import { Head, Avatar, Empty } from '@/components/Shared';
import { ROLE_LABEL } from '@/lib/types';
export const metadata = { title: 'Team' };
export default async function Team() {
  const t = await data.content();
  const team = await data.team();
  return <><Head title={t['team.title']}>{t['team.intro']}</Head><div className="wrap">
    {team.length ? <div className="people big">{team.map((m) => <Link key={m.id} href={`/team/${m.username}`}><Avatar src={m.avatar} name={m.username} size={132} /><strong>{m.displayName || m.username}</strong><small>{m.position || ROLE_LABEL[m.role]}</small><p>{m.bio.slice(0, 120)}</p></Link>)}</div>
      : <Empty title="The team is not listed yet">Anyone given the Administrator or Game Builder role appears here automatically.</Empty>}
  </div></>;
}
