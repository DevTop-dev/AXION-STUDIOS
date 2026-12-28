import Link from 'next/link';
export default function NotFound() { return <div className="wrap section"><h1>Page not found</h1><p>The address may be mistyped, or the content was removed.</p><Link className="btn" href="/">Back to home</Link></div>; }
