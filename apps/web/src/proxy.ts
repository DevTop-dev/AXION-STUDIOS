import { NextResponse, type NextRequest } from 'next/server';

// The old address only tells visitors where the site went. /api stays reachable there,
// so launchers installed before 0.3.1 and images linked in old emails keep working.
const OLD_HOST = 'axion-studios-omega.vercel.app';
const NEW_ORIGIN = 'https://zehuy.bid';

export function proxy(req: NextRequest) {
  if (req.headers.get('host') !== OLD_HOST) return NextResponse.next();
  const target = new URL(req.nextUrl.pathname + req.nextUrl.search, NEW_ORIGIN).href.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  return new NextResponse(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>We have moved | AXION STUDIOS</title><style>
body{margin:0;min-height:100vh;display:grid;place-items:center;background:#08080a;color:#ece9e2;font:17px/1.6 system-ui,sans-serif;text-align:center;padding:24px;box-sizing:border-box}
h1{font:800 clamp(40px,8vw,76px)/1 'Avenir Next Condensed','Bahnschrift Condensed','Arial Narrow',sans-serif;margin:0 0 18px}
p{margin:0 auto 30px;max-width:44ch;color:#cfccc4}
a{display:inline-block;background:#eda13a;color:#150d02;font-weight:700;text-decoration:none;padding:15px 34px;border-radius:2px}
</style></head><body><main><h1>AXION STUDIOS has moved</h1>
<p>The website has been renewed and now lives at zehuy.bid. This old address is no longer in use.</p>
<a href="${target}">Go to zehuy.bid</a></main></body></html>`, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}

export const config = { matcher: ['/((?!api/|_next/).*)'] };
