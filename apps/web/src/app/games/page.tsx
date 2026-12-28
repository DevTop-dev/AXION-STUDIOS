import * as data from '@/lib/server/data';
import Catalog from './Catalog';
import { Head } from '@/components/Shared';
export const metadata = { title: 'Games' };
export default async function Games() {
  return <><Head title="Games">All our games in one place, for Windows and macOS.</Head><Catalog games={await data.games()} /></>;
}
