// Chart pins: the moments on a candle chart worth looking at, each explained when tapped.
// From CoinGecko: the largest onchain trades (buy or sell) and the latest news. From the candles
// themselves: the sharpest single-candle moves and the volume spikes.
export type Candle = { t: number; o: number; h: number; l: number; c: number; v: number };
export type TradeEv = { t: number; kind: 'buy' | 'sell'; usd: number; amount: number; price: number; tx: string };
export type NewsEv = { t: number; title: string; url: string; source: string };
export type Events = { trades?: TradeEv[]; news?: NewsEv[] } | null;
export type Pin = {
  i: number; t: number; kind: 'up' | 'down' | 'vol' | 'buy' | 'sell' | 'news'; dir: 'up' | 'down' | 'news'; glyph: string;
  title: string; when: string; k1: string; v1: string; k2: string; v2: string; note: string;
  url?: string; linkLabel?: string;
};

const usd = (n: number) => '$' + (n >= 1 ? n.toLocaleString('en-US', { maximumFractionDigits: 2 }) : String(+n.toPrecision(3)));
const compact = (n: number) => '$' + (n >= 1e9 ? (n / 1e9).toFixed(2) + 'B' : n >= 1e6 ? (n / 1e6).toFixed(2) + 'M' : n >= 1e3 ? (n / 1e3).toFixed(1) + 'K' : n.toFixed(0));
const amt = (n: number) => (n >= 1000 ? Math.round(n).toLocaleString('en-US') : String(+n.toPrecision(4)));

export function computePins(candles: Candle[], daily: boolean, ev?: Events, symbol = '', max = 5): Pin[] {
  const n = candles.length;
  if (n < 8) return [];
  const step = candles[1].t - candles[0].t || 1;
  const whenOf = (ms: number) => {
    const d = new Date(ms);
    return daily
      ? d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
      : d.toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  };
  const indexAt = (ms: number) => {
    if (ms < candles[0].t || ms >= candles[n - 1].t + step) return -1;
    let lo = 0, hi = n - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (candles[mid].t <= ms) lo = mid; else hi = mid - 1; }
    return lo;
  };
  const taken: number[] = [];
  const free = (i: number) => taken.every((j) => Math.abs(j - i) >= 3);
  const pins: Pin[] = [];

  // 1) largest trades from CoinGecko (up to 2), then the newest headline (1)
  (ev?.trades || []).slice().sort((a, b) => b.usd - a.usd).forEach((tr) => {
    if (pins.filter((p) => p.kind === 'buy' || p.kind === 'sell').length >= 2) return;
    const i = indexAt(tr.t);
    if (i < 0 || !free(i)) return;
    taken.push(i);
    pins.push({
      i, t: candles[i].t, kind: tr.kind, dir: tr.kind === 'buy' ? 'up' : 'down', glyph: tr.kind === 'buy' ? 'B' : 'S',
      title: 'Large ' + tr.kind + ', ' + compact(tr.usd), when: whenOf(tr.t),
      k1: 'Size', v1: amt(tr.amount) + (symbol ? ' ' + symbol : ''), k2: 'Price at trade', v2: usd(tr.price),
      note: 'One of the biggest trades in this pool for this period. On-chain data provided by GeckoTerminal.',
      url: 'https://solscan.io/tx/' + tr.tx, linkLabel: 'View transaction on Solscan',
    });
  });
  const newest = (ev?.news || []).slice().sort((a, b) => b.t - a.t).find((nw) => { const i = indexAt(nw.t); return i >= 0 && free(i); });
  if (newest) {
    const i = indexAt(newest.t);
    taken.push(i);
    pins.push({
      i, t: candles[i].t, kind: 'news', dir: 'news', glyph: 'N',
      title: newest.title, when: whenOf(newest.t), k1: 'Source', v1: newest.source || 'CoinGecko News', k2: 'Type', v2: 'News',
      note: 'A headline published around this time. It may or may not have moved the price. Source: CoinGecko.',
      url: newest.url, linkLabel: 'Read the article',
    });
  }

  // 2) standout candles from the chart itself fill the remaining slots
  const rets = candles.map((c) => (c.o > 0 ? (c.c - c.o) / c.o : 0));
  const mean = rets.reduce((s, r) => s + Math.abs(r), 0) / n;
  const sd = Math.sqrt(rets.reduce((s, r) => s + (Math.abs(r) - mean) ** 2, 0) / n) || 1e-9;
  const avgV = candles.reduce((s, c) => s + (c.v || 0), 0) / n || 0;
  const scored = candles.map((c, i) => {
    const z = (Math.abs(rets[i]) - mean) / sd;
    const vx = avgV > 0 ? (c.v || 0) / avgV : 0;
    return { i, z, vx, score: Math.max(z, 0) + Math.max(vx - 1, 0) * 0.5 };
  }).filter((s) => s.z >= 2 || s.vx >= 3).sort((a, b) => b.score - a.score);
  for (const s of scored) {
    if (pins.length >= max) break;
    if (!free(s.i)) continue;
    taken.push(s.i);
    const c = candles[s.i];
    const r = rets[s.i];
    const big = s.z >= 2;
    const kind: Pin['kind'] = big ? (r >= 0 ? 'up' : 'down') : 'vol';
    pins.push({
      i: s.i, t: c.t, kind, dir: r >= 0 ? 'up' : 'down',
      glyph: kind === 'up' ? '↑' : kind === 'down' ? '↓' : 'V',
      title: big ? (r >= 0 ? 'Up ' : 'Down ') + Math.abs(r * 100).toFixed(1) + '% in one candle' : 'Volume spike',
      when: whenOf(c.t),
      k1: 'Move', v1: usd(c.o) + ' → ' + usd(c.c) + ' (' + (r >= 0 ? '+' : '') + (r * 100).toFixed(1) + '%)',
      k2: 'Volume', v2: compact(c.v || 0) + (avgV > 0 ? ' (' + s.vx.toFixed(1) + 'x the average here)' : ''),
      note: 'Marked because it stands out from the other candles in this view. It shows what happened, not why.',
    });
  }
  return pins.sort((a, b) => a.i - b.i);
}
