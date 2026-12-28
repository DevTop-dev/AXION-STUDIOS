import * as data from '@/lib/server/data';
import { Head, NewsList, Empty } from '@/components/Shared';
export const metadata = { title: 'News' };
export default async function News() {
  const items = await data.news();
  return <><Head title="News">Announcements, game updates and community news.</Head><div className="wrap narrow">{items.length ? <NewsList items={items} /> : <Empty title="No news yet">The first announcement will appear here.</Empty>}</div></>;
}
