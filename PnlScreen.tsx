import React, { useEffect, useMemo, useState } from 'react';
import Attribution from './Attribution';
import { View, Modal, TouchableOpacity, ScrollView, Image, Share } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Text from '../components/shared/AppText';
import { loadPnl, summarize, fetchCategories, PnlRaw, PnlRow, HeldToken, CatInfo } from './pnl';
import { fetchTokenCheck } from './tokenCheck';
import TokenPnlScreen from './TokenPnlScreen';
import { Pulse, Bone } from './Skeleton';

const GREEN = '#6fd08c', RED = '#f87171', AMBER = '#f5c451', MUTED = '#8a8a8a';
const usd = (n: number) => (n < 0 ? '-' : n > 0 ? '+' : '') + '$' + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const col = (n: number) => (n > 0.005 ? GREEN : n < -0.005 ? RED : '#fff');
const px = (n: number) => '$' + (n >= 1 ? n.toLocaleString('en-US', { maximumFractionDigits: 2 }) : String(+n.toPrecision(3)));

const riskCache: Record<string, string> = {};

function Loading() {
  return (
    <Pulse>
      <View style={{ padding: 16 }}>
        <Bone h={150} r={24} style={{ backgroundColor: '#141414' }} />
        {[0, 1, 2, 3].map((i) => (
          <View key={i} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 14, marginTop: i === 0 ? 20 : 0, borderTopWidth: 1, borderTopColor: '#1c1c1c' }}>
            <Bone w={38} h={38} r={19} />
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Bone w={80} h={13} />
              <Bone w={140} h={10} style={{ marginTop: 8 }} />
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Bone w={60} h={13} />
              <Bone w={40} h={10} style={{ marginTop: 8 }} />
            </View>
          </View>
        ))}
      </View>
    </Pulse>
  );
}

const RANGES: { label: string; days: number | null; text: string }[] = [
  { label: '1D', days: 1, text: 'the last 24 hours' },
  { label: '7D', days: 7, text: 'the last 7 days' },
  { label: '30D', days: 30, text: 'the last 30 days' },
  { label: 'All', days: null, text: 'all of your history' },
];

export default function PnlScreen({ visible, onClose, pubkey, tokens, solBalance, onTokenPress, onTrade }: {
  visible: boolean; onClose: () => void; pubkey: string; tokens: HeldToken[]; solBalance: number;
  onTokenPress?: (r: PnlRow) => void; onTrade?: (r: PnlRow) => void;
}) {
  const [raw, setRaw] = useState<PnlRaw | null>(null);
  const [range, setRange] = useState(3);
  const rng = RANGES[range];
  const res = useMemo(() => (raw ? summarize(raw, rng.days) : null), [raw, range]);
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(false);
  const [cats, setCats] = useState<Record<string, CatInfo>>({});
  const [cat, setCat] = useState('All');
  const [risk, setRisk] = useState<Record<string, string>>({});
  const [picked, setPicked] = useState<PnlRow | null>(null);

  useEffect(() => {
    if (!visible || !pubkey) return;
    let dead = false;
    setLoading(true); setErr(''); setRaw(null); setCats({}); setCat('All'); setPicked(null);
    loadPnl(pubkey, tokens, solBalance)
      .then((r) => { if (!dead) setRaw(r); })
      .catch(() => { if (!dead) setErr('Could not load your history. Try again in a moment.'); })
      .finally(() => { if (!dead) setLoading(false); });
    return () => { dead = true; };
  }, [visible, pubkey]);

  // CoinGecko categories and a quick risk check for the biggest movers, loaded after the numbers are on screen.
  useEffect(() => {
    if (!raw) return;
    let dead = false;
    const all = summarize(raw, null).rows;
    fetchCategories(all.map((r) => r.mint)).then((c) => { if (!dead) setCats(c); }).catch(() => {});
    (async () => {
      for (const r of all.slice(0, 8)) {
        if (dead) return;
        if (riskCache[r.mint] === undefined) {
          try { riskCache[r.mint] = (await fetchTokenCheck(r.mint)).verdict.level; } catch { riskCache[r.mint] = 'unknown'; }
        }
        if (!dead) setRisk((o) => ({ ...o, [r.mint]: riskCache[r.mint] }));
      }
    })();
    return () => { dead = true; };
  }, [raw]);

  const groupOf = (mint: string) => (cats[mint] && cats[mint].group) || 'Other';
  const groups = useMemo(() => {
    if (!res || !Object.keys(cats).length) return [] as string[];
    return Array.from(new Set(res.rows.map((r) => groupOf(r.mint))));
  }, [res, cats]);
  const active = cat === 'All' || groups.includes(cat) ? cat : 'All';
  const shown = useMemo(() => (res ? res.rows.filter((r) => active === 'All' || groupOf(r.mint) === active) : []), [res, cats, active]);
  const total = shown.reduce((s, r) => s + r.unrealized + r.realized, 0);
  const unreal = shown.reduce((s, r) => s + r.unrealized, 0);
  const real = shown.reduce((s, r) => s + r.realized, 0);
  const counted = shown.filter((r) => Math.abs(r.unrealized + r.realized) > 0.005);
  const wins = counted.filter((r) => r.unrealized + r.realized > 0.005).length;

  const share = () => {
    if (!res) return;
    const msg = 'My PnL on ChatFi (' + rng.text + '): ' + usd(total) + '. ' + wins + ' of ' + counted.length + ' tokens in profit, ' + res.swaps + ' swaps. Data provided by CoinGecko.';
    Share.share({ message: msg }).catch(() => {});
  };

  const Card = ({ k, v, c, sub }: { k: string; v: string; c?: string; sub?: string }) => (
    <View style={{ width: '48.5%', backgroundColor: '#141414', borderRadius: 18, padding: 14, marginBottom: 10 }}>
      <Text style={{ color: MUTED, fontSize: 12 }}>{k}</Text>
      <Text style={{ color: c || '#fff', fontWeight: 'bold', fontSize: 20, marginTop: 4 }}>{v}</Text>
      {sub ? <Text style={{ color: MUTED, fontSize: 12, marginTop: 2 }}>{sub}</Text> : null}
    </View>
  );

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" statusBarTranslucent onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: '#000', paddingTop: 48 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingBottom: 12 }}>
          <TouchableOpacity onPress={onClose} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}>
            <Ionicons name="chevron-back" size={26} color="#fff" />
          </TouchableOpacity>
          <Text style={{ color: '#fff', fontSize: 18, fontWeight: 'bold', marginLeft: 8 }}>PNL analysis</Text>
        </View>

        {loading && <Loading />}
        {!!err && <Text style={{ color: RED, textAlign: 'center', padding: 24 }}>{err}</Text>}

        {res && (
          <>
            <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 110 }}>
              <View style={{ flexDirection: 'row', marginBottom: 14 }}>
                {RANGES.map((x, i) => (
                  <TouchableOpacity key={x.label} onPress={() => setRange(i)} style={{ paddingHorizontal: 16, paddingVertical: 7, borderRadius: 999, marginRight: 8, backgroundColor: i === range ? '#fff' : '#222' }}>
                    <Text style={{ color: i === range ? '#000' : '#9a9a9a', fontWeight: '700', fontSize: 13 }}>{x.label}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' }}>
                <Card k="Total PnL" v={usd(total)} c={col(total)} />
                <Card k="Unrealized" v={usd(unreal)} c={col(unreal)} />
                <Card k="Realized" v={usd(real)} c={col(real)} />
                <Card k="Win rate" v={counted.length ? Math.round((wins / counted.length) * 100) + '%' : '-'} sub={counted.length ? wins + ' of ' + counted.length + ' tokens' : undefined} />
              </View>

              {groups.length > 0 && (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 6, marginBottom: 4 }}>
                  {['All', ...groups].map((g) => (
                    <TouchableOpacity key={g} onPress={() => setCat(g)} style={{ paddingHorizontal: 16, paddingVertical: 8, borderRadius: 999, marginRight: 8, backgroundColor: g === active ? '#fff' : '#1a1a1a' }}>
                      <Text style={{ color: g === active ? '#000' : '#bdbdbd', fontWeight: '700', fontSize: 13 }}>{g}</Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              )}

              {shown.length === 0 ? (
                <Text style={{ color: MUTED, textAlign: 'center', marginTop: 28, lineHeight: 20 }}>
                  No priced trades in {rng.text}. Trades made with USDC or SOL in the app show up here.
                </Text>
              ) : (
                <View style={{ marginTop: 14 }}>
                  {shown.map((r) => {
                    const net = r.unrealized + r.realized;
                    const sub = r.avgBuy != null
                      ? 'Avg buy ' + px(r.avgBuy) + (rng.days == null && r.coverage < 0.98 && r.held > 0 ? ' · ' + Math.round(r.coverage * 100) + '% of balance covered' : '')
                      : r.held > 0 ? 'No cost data for your balance' : 'Sold out';
                    const rk = risk[r.mint];
                    return (
                      <TouchableOpacity key={r.mint} activeOpacity={0.7} onPress={() => setPicked(r)} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 13, borderTopWidth: 1, borderTopColor: '#1c1c1c' }}>
                        {r.logo ? (
                          <Image source={{ uri: r.logo }} style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: '#222' }} />
                        ) : (
                          <View style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: '#222', alignItems: 'center', justifyContent: 'center' }}>
                            <Text style={{ color: '#fff', fontWeight: 'bold' }}>{r.symbol.slice(0, 1)}</Text>
                          </View>
                        )}
                        <View style={{ flex: 1, marginLeft: 12 }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                            <Text style={{ color: '#fff', fontWeight: 'bold', fontSize: 15 }}>{r.symbol}</Text>
                            {rk === 'risk' || rk === 'caution' ? <Ionicons name="warning" size={14} color={rk === 'risk' ? RED : AMBER} style={{ marginLeft: 6 }} /> : null}
                          </View>
                          <Text style={{ color: MUTED, fontSize: 12 }}>{sub}</Text>
                        </View>
                        <View style={{ alignItems: 'flex-end' }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                            {Math.abs(net) > 0.005 ? <Ionicons name={net > 0 ? 'arrow-up' : 'arrow-down'} size={13} color={col(net)} style={{ marginRight: 3 }} /> : null}
                            <Text style={{ color: col(net), fontWeight: 'bold' }}>{usd(net)}</Text>
                          </View>
                          {r.pct != null && r.held > 0 ? <Text style={{ color: col(r.pct), fontSize: 12 }}>{(r.pct >= 0 ? '+' : '') + r.pct.toFixed(1) + '%'}</Text> : null}
                        </View>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}

              <Text style={{ color: '#6d6d6d', fontSize: 12, textAlign: 'center', marginTop: 22, lineHeight: 18 }}>
                Trades made in {rng.text}: {res.swaps} swaps{res.notCovered > 0 ? '. ' + res.notCovered + ' token' + (res.notCovered > 1 ? 's' : '') + ' you hold (received by transfer or bought without USDC or SOL) not included' : ''}.
              </Text>
              <View style={{ alignItems: 'center', marginTop: 8 }}><Attribution /></View>
            </ScrollView>

            <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: 16, backgroundColor: '#000', borderTopWidth: 1, borderTopColor: '#1c1c1c' }}>
              <TouchableOpacity onPress={share} activeOpacity={0.85} style={{ backgroundColor: '#141414', borderRadius: 999, paddingVertical: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name="share-social-outline" size={18} color="#fff" style={{ marginRight: 8 }} />
                <Text style={{ color: '#fff', fontWeight: 'bold', fontSize: 15 }}>Share PnL</Text>
              </TouchableOpacity>
            </View>
          </>
        )}

        <TokenPnlScreen
          visible={!!picked}
          row={picked}
          raw={raw}
          group={picked ? groupOf(picked.mint) : undefined}
          onClose={() => setPicked(null)}
          onTrade={onTrade ? (r) => { setPicked(null); onTrade(r); } : undefined}
          onDetails={onTokenPress ? (r) => { setPicked(null); onTokenPress(r); } : undefined}
        />
      </View>
    </Modal>
  );
}
