// Chart pins: mark the moments on a candle chart worth looking at, and explain each one.
// Stage 1 works from the candles the chart already loads (no extra calls): the biggest single-candle
// moves and the volume spikes. Trade and news pins from CoinGecko come on top of this.
export type Candle = { t: number; o: number; h: number; l: number; c: number; v: number };
export type Pin = {
  i: number; t: number; kind: 'up' | 'down' | 'vol'; dir: 'up' | 'down'; glyph: string; title: string; when: string;
  k1: string; v1: string; k2: string; v2: string; note: string;
};

const usd = (n: number) => '$' + (n >= 1 ? n.toLocaleString('en-US', { maximumFractionDigits: 2 }) : String(+n.toPrecision(3)));
const compact = (n: number) => '$' + (n >= 1e9 ? (n / 1e9).toFixed(2) + 'B' : n >= 1e6 ? (n / 1e6).toFixed(2) + 'M' : n >= 1e3 ? (n / 1e3).toFixed(1) + 'K' : n.toFixed(0));

export function computePins(candles: Candle[], daily: boolean, max = 4): Pin[] {
  const n = candles.length;
  if (n < 8) return [];
  const rets = candles.map((c) => (c.o > 0 ? (c.c - c.o) / c.o : 0));
  const mean = rets.reduce((s, r) => s + Math.abs(r), 0) / n;
  const sd = Math.sqrt(rets.reduce((s, r) => s + (Math.abs(r) - mean) ** 2, 0) / n) || 1e-9;
  const avgV = candles.reduce((s, c) => s + (c.v || 0), 0) / n || 0;
  const scored = candles.map((c, i) => {
    const z = (Math.abs(rets[i]) - mean) / sd;
    const vx = avgV > 0 ? (c.v || 0) / avgV : 0;
    return { i, z, vx, score: Math.max(z, 0) + Math.max(vx - 1, 0) * 0.5 };
  }).filter((s) => s.z >= 2 || s.vx >= 3).sort((a, b) => b.score - a.score);

  const picked: typeof scored = [];
  for (const s of scored) {
    if (picked.length >= max) break;
    if (picked.every((p) => Math.abs(p.i - s.i) >= 3)) picked.push(s);
  }
  return picked.sort((a, b) => a.i - b.i).map((s) => {
    const c = candles[s.i];
    const r = rets[s.i];
    const big = s.z >= 2;
    const kind: Pin['kind'] = big ? (r >= 0 ? 'up' : 'down') : 'vol';
    const d = new Date(c.t);
    const when = daily
      ? d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
      : d.toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    return {
      i: s.i, t: c.t, kind, dir: r >= 0 ? 'up' : 'down',
      glyph: kind === 'up' ? '↑' : kind === 'down' ? '↓' : 'V',
      title: big ? (r >= 0 ? 'Up ' : 'Down ') + Math.abs(r * 100).toFixed(1) + '% in one candle' : 'Volume spike',
      when,
      k1: 'Move', v1: usd(c.o) + ' → ' + usd(c.c) + ' (' + (r >= 0 ? '+' : '') + (r * 100).toFixed(1) + '%)',
      k2: 'Volume', v2: compact(c.v || 0) + (avgV > 0 ? ' (' + s.vx.toFixed(1) + 'x the average here)' : ''),
      note: 'Marked because it stands out from the other candles in this view. It shows what happened, not why.',
    };
  });
}
