'use client';
import { useEffect, useRef } from 'react';

const COLORS: [RegExp, string][] = [[/^floor_grass/, '#3f7d2c'], [/^floor_water/, '#2a66a8'], [/^floor_sand/, '#c9b37a'], [/^floor_snow/, '#e8eef2'], [/^floor_(wood|parquet)/, '#8a5a32'], [/^floor/, '#77736c'],
  [/^(tree|bush|flower)/, '#1d5c22'], [/^(wall|window|door|fence|glass)/, '#d9d4c8'], [/^roof/, '#8c3b2e'], [/^start/, '#34d399'], [/^finish/, '#facc15'], [/^(monster|spikes|lava)/, '#e5484d'], [/^(key|coin|locked)/, '#f5a524']];

/** Each piece is [name, x, level, z, quarter turns]; the ground squares are two metres. */
export default function Plan({ data }: { data: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const pieces: [string, number, number, number, number][] = [...JSON.parse(data).pieces].sort((a, b) => a[2] - b[2]);
    const xs = pieces.map((p) => p[1]), zs = pieces.map((p) => p[3]);
    const x0 = Math.min(...xs) - 1, z0 = Math.min(...zs) - 1;
    const cell = Math.max(2, Math.min(24, Math.floor(900 / Math.max(Math.max(...xs) - x0 + 2, Math.max(...zs) - z0 + 2))));
    canvas.width = (Math.max(...xs) - x0 + 2) * cell; canvas.height = (Math.max(...zs) - z0 + 2) * cell;
    const g = canvas.getContext('2d')!;
    for (const [name, x, , z, r] of pieces) {
      g.fillStyle = COLORS.find(([re]) => re.test(name))?.[1] ?? '#a58a6a';
      const px = (x - x0) * cell, pz = (z - z0) * cell;
      if (/^floor/.test(name)) g.fillRect(px, pz, cell, cell);
      else if (/^(wall|window|door|locked|fence|glass)/.test(name)) r % 2 ? g.fillRect(px + cell * 0.4, pz, cell * 0.2, cell) : g.fillRect(px, pz + cell * 0.4, cell, cell * 0.2);
      else { g.beginPath(); g.arc(px + cell / 2, pz + cell / 2, cell * 0.3, 0, Math.PI * 2); g.fill(); }
    }
  }, [data]);
  return <canvas ref={ref} style={{ maxWidth: '100%', height: 'auto', background: '#111', borderRadius: 6 }} />;
}
