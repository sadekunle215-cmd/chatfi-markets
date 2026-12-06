// Portfolio profit and loss for a Solana wallet, for any time range.
// Cost basis comes from the wallet's own swap history (Helius), valued in USD through USDC/USDT or
// through SOL priced by CoinGecko at the time of each swap. Buys are kept as lots and sells use the
// oldest lots first, so a range like "7 days" means: profit from sales made in that range, plus the
// open profit on what you bought in that range and still hold. Anything that cannot be priced
// honestly (tokens received by transfer, swaps between two unpriced tokens) is left out and counted.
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
type Lot = { t: number; qty: number; cost: number };
export type PnlRaw = {
  lots: Record<string, Lot[]>;
  realized: { mint: string; t: number; pnl: number }[];
  held: Record<string, HeldToken>;
  meta: Record<string, { symbol: string; logo?: string }>;
  swapTimes: number[];
  notCovered: number;
};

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

export async function loadPnl(pubkey: string, tokens: HeldToken[], solBalance: number): Promise<PnlRaw> {
  const swaps = (await fetchSwaps(pubkey)).filter((t: any) => t && t.timestamp && !t.transactionError);
  swaps.sort((a: any, b: any) => a.timestamp - b.timestamp);
  const t0 = swaps.length ? swaps[0].timestamp : Math.floor(Date.now() / 1000) - 86400;
  const sp = await solPrices(t0, Math.floor(Date.now() / 1000));

  const lots: Record<string, Lot[]> = {};
  const realized: PnlRaw['realized'] = [];
  const swapTimes: number[] = [];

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
    const ms = tx.timestamp * 1000;
    const L = (lots[mint] = lots[mint] || []);
    if (wantSign === 1) {
      L.push({ t: ms, qty: amt, cost: usd });
    } else {
      let remaining = amt;
      const perUnit = usd / amt;
      let pnl = 0, used = 0;
      while (remaining > 0 && L.length) {
        const lot = L[0];
        const take = Math.min(lot.qty, remaining);
        const costPart = lot.cost * (take / lot.qty);
        pnl += take * perUnit - costPart;
        lot.qty -= take; lot.cost -= costPart; remaining -= take; used += take;
        if (lot.qty <= 1e-12) L.shift();
      }
      if (used > 0) realized.push({ mint, t: ms, pnl });
    }
    swapTimes.push(ms);
  }

  const held: Record<string, HeldToken> = {};
  tokens.forEach((t) => { if (t.mint && !STABLES.has(t.mint) && t.amount > 0) held[t.mint] = t; });
  if (solBalance > 0) held[SOL_MINT] = { mint: SOL_MINT, symbol: 'SOL', amount: solBalance, price: sp.now || held[SOL_MINT]?.price || 0, logoURI: SOL_LOGO };

  const mints = new Set<string>([...Object.keys(lots), ...realized.map((r) => r.mint)]);
  const meta: PnlRaw['meta'] = {};
  mints.forEach((m) => {
    const h = held[m];
    meta[m] = { symbol: h?.symbol || (m === SOL_MINT ? 'SOL' : m.slice(0, 4)), logo: h?.logoURI || (m === SOL_MINT ? SOL_LOGO : undefined) };
  });
  // Tokens that are no longer held have no name or logo yet: look them up so rows never show a raw address.
  await Promise.all(Array.from(mints).filter((m) => !meta[m].logo || meta[m].symbol === m.slice(0, 4)).map(async (m) => {
    try {
      const res = await fetch('https://lite-api.jup.ag/tokens/v2/search?query=' + m);
      const d: any = await res.json();
      const t = Array.isArray(d) ? d.find((x: any) => (x.id || x.address) === m) || d[0] : null;
      if (t) {
        if (t.symbol) meta[m].symbol = t.symbol;
        meta[m].logo = t.icon || t.logoURI || t.image || meta[m].logo;
      }
    } catch {}
  }));

  let notCovered = 0;
  Object.keys(held).forEach((m) => { if (!(lots[m] && lots[m].length) && !realized.some((r) => r.mint === m)) notCovered++; });
  return { lots, realized, held, meta, swapTimes, notCovered };
}

// days = 1, 7, 30, or null for everything.
export function summarize(raw: PnlRaw, days: number | null): PnlResult {
  const since = days ? Date.now() - days * 86400000 : 0;
  const rows: PnlRow[] = [];
  const mints = new Set<string>([...Object.keys(raw.lots), ...raw.realized.map((r) => r.mint)]);
  mints.forEach((mint) => {
    const real = raw.realized.filter((r) => r.mint === mint && r.t >= since).reduce((s, r) => s + r.pnl, 0);
    const open = (raw.lots[mint] || []).filter((l) => l.t >= since);
    const allQty = (raw.lots[mint] || []).reduce((s, l) => s + l.qty, 0);
    const qty = open.reduce((s, l) => s + l.qty, 0);
    const cost = open.reduce((s, l) => s + l.cost, 0);
    if (qty <= 0 && Math.abs(real) < 0.005) return;
    const h = raw.held[mint];
    const price = h && h.price > 0 ? h.price : null;
    const heldAmt = h ? h.amount : 0;
    const tracked = Math.min(qty, heldAmt);
    const avg = qty > 0 ? cost / qty : null;
    const unreal = avg != null && price != null ? tracked * (price - avg) : 0;
    const m = raw.meta[mint] || { symbol: mint.slice(0, 4) };
    rows.push({
      mint, symbol: m.symbol, logo: m.logo, held: heldAmt, price, avgBuy: avg,
      unrealized: unreal, realized: real,
      pct: avg != null && price != null && avg > 0 ? (price / avg - 1) * 100 : null,
      coverage: heldAmt > 0 ? Math.min(1, allQty / heldAmt) : 1,
    });
  });
  rows.sort((a, b) => Math.abs(b.unrealized + b.realized) - Math.abs(a.unrealized + a.realized));
  const unrealized = rows.reduce((s, r) => s + r.unrealized, 0);
  const realized = rows.reduce((s, r) => s + r.realized, 0);
  return { rows, unrealized, realized, total: unrealized + realized, swaps: raw.swapTimes.filter((t) => t >= since).length, notCovered: raw.notCovered };
}

// CoinGecko categories (Memes, DeFi, AI, RWA...) for the tokens in a wallet, through ChatFi's server.
export type CatInfo = { group: string; categories: string[] };
export async function fetchCategories(mints: string[]): Promise<Record<string, CatInfo>> {
  const out: Record<string, CatInfo> = {};
  const list = Array.from(new Set(mints)).filter((m) => m && m !== SOL_MINT);
  if (mints.includes(SOL_MINT)) out[SOL_MINT] = { group: 'Layer 1', categories: [] };
  for (let i = 0; i < list.length; i += 25) {
    try {
      const r = await fetch('https://pay.chatfi.pro/api/token-categories?mints=' + list.slice(i, i + 25).join(','));
      if (!r.ok) continue;
      const d: any = await r.json();
      if (d && typeof d === 'object') Object.assign(out, d);
    } catch {}
  }
  return out;
}
