'use client';
import { useEffect, useRef } from 'react';

const COLORS: [RegExp, string][] = [[/^floor_grass/, '#3f7d2c'], [/^floor_water/, '#2a66a8'], [/^floor_sand/, '#c9b37a'], [/^floor_snow/, '#e8eef2'], [/^floor_(wood|parquet)/, '#8a5a32'], [/^floor/, '#77736c'],
  [/^(tree|bush|flower)/, '#1d5c22'], [/^(wall|half|window|door|arch|fence|pillar)/, '#d9d4c8'], [/^roof/, '#8c3b2e'], [/^start/, '#34d399'], [/^finish/, '#facc15'], [/^(monster|spikes|lava)/, '#e5484d'], [/^(key|coin|locked)/, '#f5a524']];

/** Each piece is [name, x, height, z, eighth turns], in metres; the ground squares are two metres. */
export default function Plan({ data }: { data: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const pieces: [string, number, number, number, number][] = [...JSON.parse(data).pieces].sort((a, b) => a[2] - b[2]);
    const xs = pieces.map((p) => p[1]), zs = pieces.map((p) => p[3]);
    const x0 = Math.min(...xs) - 2, z0 = Math.min(...zs) - 2;
    const wide = Math.max(...xs) - x0 + 2, deep = Math.max(...zs) - z0 + 2;
    const m = Math.max(1, Math.min(14, 900 / Math.max(wide, deep)));
    canvas.width = wide * m; canvas.height = deep * m;
    const g = canvas.getContext('2d')!;
    for (const [name, x, , z, r] of pieces) {
      g.fillStyle = COLORS.find(([re]) => re.test(name))?.[1] ?? '#a58a6a';
      const px = (x - x0) * m, pz = (z - z0) * m;
      if (/^(floor|roof|stairs|bridge|spikes)/.test(name)) g.fillRect(px - m, pz - m, 2 * m, 2 * m);
      else if (/^(wall|half|window|door|arch|locked|fence)/.test(name)) r % 4 === 2 ? g.fillRect(px - 0.2 * m, pz - m, 0.4 * m, 2 * m) : g.fillRect(px - m, pz - 0.2 * m, 2 * m, 0.4 * m);
      else { g.beginPath(); g.arc(px, pz, (/^(tree|boulder|car|fountain)/.test(name) ? 1.2 : 0.5) * m, 0, Math.PI * 2); g.fill(); }
    }
  }, [data]);
  return <canvas ref={ref} style={{ maxWidth: '100%', height: 'auto', background: '#111', borderRadius: 6 }} />;
}
