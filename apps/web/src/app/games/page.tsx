import * as data from '@/lib/server/data';
import Catalog from './Catalog';
import { Head } from '@/components/Shared';
export const metadata = { title: 'Games' };
export default async function Games() {
  const t = await data.content();
  return <><Head title={t['games.title']}>{t['games.intro']}</Head><Catalog games={await data.games()} /></>;
}
