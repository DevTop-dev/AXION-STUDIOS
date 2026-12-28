import { notFound } from 'next/navigation';
import * as data from '@/lib/server/data';
import { date } from '@/components/Shared';
import { mediaUrl, KIND_LABEL } from '@/lib/types';
export default async function Article({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const n = (await data.news()).find((x) => x.slug === slug);
  if (!n) notFound();
  return <article className="wrap narrow article"><h1>{n.title}</h1><p className="meta">{KIND_LABEL[n.kind]}, {date(n.publishedAt)}</p>{n.cover && <img src={mediaUrl(n.cover)} alt="" />}<p className="lead">{n.excerpt}</p><div className="prose">{n.body}</div></article>;
}
