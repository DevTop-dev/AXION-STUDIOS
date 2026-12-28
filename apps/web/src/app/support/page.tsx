import { Head } from '@/components/Shared';
import TicketForm from './TicketForm';
export const metadata = { title: 'Support' };
const FAQ = [
  ['How do I play a game?', 'Download the AXION Launcher from the download page, sign in with your website account, install the game, then press Play.'],
  ['Why do I need to verify my email?', 'Downloads, reviews and the wishlist need a verified address. Click the link in the email we sent you.'],
  ['The email never arrived.', 'Check your spam folder, or resend it from your Account page.'],
  ['My download stopped.', 'The launcher continues where it left off. You can also use the Pause and Resume buttons.'],
  ['Do the games run on phones or consoles?', 'No. We develop for Windows and macOS only.'],
];
export default function Support() {
  return <><Head title="Support Center">Common questions, and if those do not help, write to us.</Head>
    <div className="wrap split section"><div><h2>FAQ</h2>{FAQ.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}</div><div id="form"><h2>Send us a message</h2><TicketForm /></div></div></>;
}
