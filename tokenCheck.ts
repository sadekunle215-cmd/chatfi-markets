// Token check client. The CoinGecko key never ships in the app: it stays on ChatFi's server.
export type Level = 'good' | 'caution' | 'risk' | 'unknown';
export type Check = { id: string; label: string; value: string; meaning: string; level: Level };
export type TokenCheckResult = {
  mint: string; name: string; symbol: string; imageUrl: string | null; priceUsd: number | null;
  checks: Check[]; verdict: { level: Level; title: string; summary: string }; source: string;
};

const BASE = 'https://pay.chatfi.pro/api/token-check';
const ADDR = '[1-9A-HJ-NP-Za-km-z]{32,44}';

// Accepts a bare address, a Solana Pay link with spl-token=..., or a link/text that contains exactly one address.
export function extractMint(raw: string): string | null {
  const t = (raw || '').trim();
  const sp = t.match(new RegExp('spl-token=(' + ADDR + ')'));
  if (sp) return sp[1];
  if (new RegExp('^' + ADDR + '$').test(t)) return t;
  const all = t.match(new RegExp(ADDR, 'g'));
  return all && new Set(all).size === 1 ? all[0] : null;
}

export async function fetchTokenCheck(mint: string): Promise<TokenCheckResult> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 12000);
  try {
    const res = await fetch(BASE + '?mint=' + mint, { signal: ctrl.signal });
    if (res.status === 429) throw new Error('Too many checks right now. Try again in a few minutes.');
    if (!res.ok) throw new Error('Could not check this token right now.');
    return (await res.json()) as TokenCheckResult;
  } catch (e: any) {
    if (e?.name === 'AbortError') throw new Error('This is taking too long. Try again.');
    throw e;
  } finally {
    clearTimeout(timer);
  }
}
