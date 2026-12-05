// Portfolio profit and loss for a Solana wallet.
// Cost basis comes from the wallet's own swap history (Helius), valued in USD through USDC/USDT
// or through SOL priced by CoinGecko at the time of each swap. Current prices are the ones the
// app already holds. Tokens that arrived by transfer, or swaps that cannot be priced, are left
// out and reported as "not covered" instead of being guessed.
const HELIUS_API = 'https://pay.chatfi.pro/api/helius-rest';
const CG = 'https://api.coingecko.com/api/v3';
export const SOL_MINT = 'So11111111111111111111111111111111111111112';
export const SOL_LOGO = 'https://raw.githubusercontent.com/solana-labs/token-list/main/assets/mainnet/So11111111111111111111111111111111111111112/logo.png';
const STABLES = new Set([
  'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
  'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB',
]);

export type HeldToken = { mint: string; symbol: string; amount: number; price: number; logoURI?: string };
export type PnlRow = {
  mint: string; symbol: string; logo?: string; held: number; price: number | null;
  avgBuy: number | null; unrealized: number; realized: number; pct: number | null; coverage: number;
};
export type PnlResult = { rows: PnlRow[]; unrealized: number; realized: number; total: number; swaps: number; notCovered: number };

async function fetchSwaps(pubkey: string): Promise<any[]> {
  const all: any[] = [];
  let before = '';
  for (let page = 0; page < 3; page++) {
    const url = HELIUS_API + '/addresses/' + pubkey + '/transactions?type=SWAP&limit=100' + (before ? '&before=' + before : '');
    const r = await fetch(url);
    const d = await r.json().catch(() => null);
    if (!Array.isArray(d) || !d.length) break;
    all.push(...d);
    before = d[d.length - 1].signature;
    if (d.length < 100) break;
  }
  return all;
}

async function solPrices(fromSec: number, toSec: number): Promise<{ series: [number, number][]; now: number | null }> {
  let series: [number, number][] = [];
  let now: number | null = null;
  try {
    const r = await fetch(CG + '/coins/solana/market_chart/range?vs_currency=usd&from=' + (fromSec - 86400) + '&to=' + (toSec + 3600));
    const d: any = await r.json();
    if (Array.isArray(d?.prices)) series = d.prices.map((p: any) => [p[0] / 1000, p[1]]);
  } catch {}
  try {
    const r = await fetch(CG + '/simple/price?ids=solana&vs_currencies=usd');
    const d: any = await r.json();
    if (typeof d?.solana?.usd === 'number') now = d.solana.usd;
  } catch {}
  if (now == null && series.length) now = series[series.length - 1][1];
  return { series, now };
}

function priceAt(series: [number, number][], t: number): number | null {
  if (!series.length) return null;
  let best = series[0], bd = Math.abs(series[0][0] - t);
  for (const p of series) { const d = Math.abs(p[0] - t); if (d < bd) { best = p; bd = d; } }
  return bd > 3 * 86400 ? null : best[1];
}

function legsOf(tx: any, pubkey: string): Record<string, number> {
  const m: Record<string, number> = {};
  (tx.accountData || []).forEach((acc: any) => {
    if (acc.account === pubkey && acc.nativeBalanceChange) m[SOL_MINT] = (m[SOL_MINT] || 0) + acc.nativeBalanceChange / 1e9;
    (acc.tokenBalanceChanges || []).forEach((c: any) => {
      if (c.userAccount === pubkey && c.rawTokenAmount) {
        const v = parseFloat(c.rawTokenAmount.tokenAmount) / Math.pow(10, c.rawTokenAmount.decimals || 0);
        if (isFinite(v)) m[c.mint] = (m[c.mint] || 0) + v;
      }
    });
  });
  return m;
}

export async function computePnl(pubkey: string, tokens: HeldToken[], solBalance: number): Promise<PnlResult> {
  const swaps = (await fetchSwaps(pubkey)).filter((t: any) => t && t.timestamp && !t.transactionError);
  swaps.sort((a: any, b: any) => a.timestamp - b.timestamp);
  const t0 = swaps.length ? swaps[0].timestamp : Math.floor(Date.now() / 1000) - 86400;
  const sp = await solPrices(t0, Math.floor(Date.now() / 1000));

  const pos: Record<string, { qty: number; cost: number; realized: number }> = {};
  const get = (m: string) => (pos[m] = pos[m] || { qty: 0, cost: 0, realized: 0 });
  let used = 0;

  for (const tx of swaps) {
    const legs = legsOf(tx, pubkey);
    const solUsd = priceAt(sp.series, tx.timestamp);
    const entries = Object.entries(legs).filter(([, v]) => Math.abs(v) > 0);
    let anchorMint = '', anchorAmt = 0, usd = 0;
    const stables = entries.filter(([k]) => STABLES.has(k)).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
    if (stables.length) { anchorMint = stables[0][0]; anchorAmt = stables[0][1]; usd = Math.abs(anchorAmt); }
    else if (legs[SOL_MINT] != null && solUsd != null && Math.abs(legs[SOL_MINT]) * solUsd >= 1) {
      anchorMint = SOL_MINT; anchorAmt = legs[SOL_MINT]; usd = Math.abs(anchorAmt) * solUsd;
    }
    if (!anchorMint || usd < 0.5) continue;
    const wantSign = anchorAmt < 0 ? 1 : -1; // spent the anchor -> bought the other token
    const cands = entries.filter(([k, v]) => k !== anchorMint && !STABLES.has(k) && Math.sign(v) === wantSign && (k !== SOL_MINT || (solUsd != null && Math.abs(v) * solUsd >= 0.5)));
    if (!cands.length) continue;
    cands.sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
    const [mint, v] = cands[0];
    const amt = Math.abs(v);
    const p = get(mint);
    if (wantSign === 1) { p.qty += amt; p.cost += usd; }
    else {
      const sellQty = Math.min(amt, p.qty);
      if (sellQty > 0 && p.qty > 0) {
        const avg = p.cost / p.qty;
        p.realized += usd * (sellQty / amt) - avg * sellQty;
        p.qty -= sellQty; p.cost -= avg * sellQty;
      }
    }
    used++;
  }

  const held: Record<string, HeldToken> = {};
  tokens.forEach((t) => { if (t.mint && !STABLES.has(t.mint) && t.amount > 0) held[t.mint] = t; });
  if (solBalance > 0) held[SOL_MINT] = { mint: SOL_MINT, symbol: 'SOL', amount: solBalance, price: sp.now || held[SOL_MINT]?.price || 0, logoURI: SOL_LOGO };

  const rows: PnlRow[] = [];
  let notCovered = 0;
  const mints = new Set<string>([...Object.keys(pos), ...Object.keys(held)]);
  mints.forEach((mint) => {
    const p = pos[mint];
    const h = held[mint];
    if (!p || (p.qty <= 0 && Math.abs(p.realized) < 0.005)) { if (h) notCovered++; return; }
    const price = h && h.price > 0 ? h.price : null;
    const heldAmt = h ? h.amount : 0;
    const tracked = Math.min(p.qty, heldAmt);
    const avg = p.qty > 0 ? p.cost / p.qty : null;
    const unreal = avg != null && price != null ? tracked * (price - avg) : 0;
    rows.push({
      mint, symbol: h?.symbol || mint.slice(0, 4), logo: h?.logoURI, held: heldAmt, price, avgBuy: avg,
      unrealized: unreal, realized: p.realized,
      pct: avg != null && price != null && avg > 0 ? (price / avg - 1) * 100 : null,
      coverage: heldAmt > 0 ? Math.min(1, tracked / heldAmt) : 1,
    });
  });
  // Tokens that are no longer held have no name or logo yet: look them up so rows never show a raw address.
  await Promise.all(rows.filter((r) => !r.logo || r.symbol === r.mint.slice(0, 4)).map(async (r) => {
    if (r.mint === SOL_MINT) { r.symbol = 'SOL'; r.logo = r.logo || SOL_LOGO; return; }
    try {
      const res = await fetch('https://lite-api.jup.ag/tokens/v2/search?query=' + r.mint);
      const d: any = await res.json();
      const t = Array.isArray(d) ? d.find((x: any) => (x.id || x.address) === r.mint) || d[0] : null;
      if (t) {
        if (t.symbol) r.symbol = t.symbol;
        r.logo = t.icon || t.logoURI || t.image || r.logo;
      }
    } catch {}
  }));
  rows.sort((a, b) => Math.abs(b.unrealized + b.realized) - Math.abs(a.unrealized + a.realized));
  const unrealized = rows.reduce((s, r) => s + r.unrealized, 0);
  const realized = rows.reduce((s, r) => s + r.realized, 0);
  return { rows, unrealized, realized, total: unrealized + realized, swaps: used, notCovered };
}
