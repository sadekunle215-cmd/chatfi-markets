import React, { useEffect, useMemo, useState } from 'react';
import Attribution from './Attribution';
import { View, Modal, TouchableOpacity, ScrollView, Image } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Text from '../components/shared/AppText';
import { loadPnl, summarize, PnlRaw, PnlRow, HeldToken } from './pnl';
import { Pulse, Bone } from './Skeleton';

const GREEN = '#6fd08c', RED = '#f87171', MUTED = '#8a8a8a';
const usd = (n: number) => (n < 0 ? '-' : n > 0 ? '+' : '') + '$' + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const col = (n: number) => (n > 0.005 ? GREEN : n < -0.005 ? RED : '#fff');
const px = (n: number) => '$' + (n >= 1 ? n.toLocaleString('en-US', { maximumFractionDigits: 2 }) : String(+n.toPrecision(3)));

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

export default function PnlScreen({ visible, onClose, pubkey, tokens, solBalance, onTokenPress }: {
  visible: boolean; onClose: () => void; pubkey: string; tokens: HeldToken[]; solBalance: number; onTokenPress?: (r: PnlRow) => void;
}) {
  const [raw, setRaw] = useState<PnlRaw | null>(null);
  const [range, setRange] = useState(3);
  const rng = RANGES[range];
  const res = useMemo(() => (raw ? summarize(raw, rng.days) : null), [raw, range]);
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!visible || !pubkey) return;
    let dead = false;
    setLoading(true); setErr(''); setRaw(null);
    loadPnl(pubkey, tokens, solBalance)
      .then((r) => { if (!dead) setRaw(r); })
      .catch(() => { if (!dead) setErr('Could not load your history. Try again in a moment.'); })
      .finally(() => { if (!dead) setLoading(false); });
    return () => { dead = true; };
  }, [visible, pubkey]);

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
          <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 60 }}>
            <View style={{ backgroundColor: '#141414', borderRadius: 24, padding: 18 }}>
              <View style={{ flexDirection: 'row', marginBottom: 14 }}>
                {RANGES.map((x, i) => (
                  <TouchableOpacity key={x.label} onPress={() => setRange(i)} style={{ paddingHorizontal: 16, paddingVertical: 7, borderRadius: 999, marginRight: 8, backgroundColor: i === range ? '#fff' : '#222' }}>
                    <Text style={{ color: i === range ? '#000' : '#9a9a9a', fontWeight: '700', fontSize: 13 }}>{x.label}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <Text style={{ color: MUTED, fontSize: 11, letterSpacing: 1.4 }}>TOTAL PROFIT AND LOSS</Text>
              <Text style={{ color: col(res.total), fontSize: 36, fontWeight: 'bold', marginTop: 4 }}>{usd(res.total)}</Text>
              <View style={{ flexDirection: 'row', marginTop: 14 }}>
                <View style={{ flex: 1, backgroundColor: '#0c0c0c', borderRadius: 14, padding: 12, marginRight: 8 }}>
                  <Text style={{ color: MUTED, fontSize: 12 }}>Unrealized</Text>
                  <Text style={{ color: col(res.unrealized), fontWeight: 'bold', marginTop: 2 }}>{usd(res.unrealized)}</Text>
                </View>
                <View style={{ flex: 1, backgroundColor: '#0c0c0c', borderRadius: 14, padding: 12 }}>
                  <Text style={{ color: MUTED, fontSize: 12 }}>Realized</Text>
                  <Text style={{ color: col(res.realized), fontWeight: 'bold', marginTop: 2 }}>{usd(res.realized)}</Text>
                </View>
              </View>
            </View>

            {res.rows.length === 0 ? (
              <Text style={{ color: MUTED, textAlign: 'center', marginTop: 28, lineHeight: 20 }}>
                No priced trades in {rng.text}. Trades made with USDC or SOL in the app show up here.
              </Text>
            ) : (
              <View style={{ marginTop: 20 }}>
                {res.rows.map((r) => {
                  const net = r.unrealized + r.realized;
                  const sub = r.avgBuy != null
                    ? 'Avg buy ' + px(r.avgBuy) + (rng.days == null && r.coverage < 0.98 && r.held > 0 ? ' · ' + Math.round(r.coverage * 100) + '% of balance covered' : '')
                    : r.held > 0 ? 'No cost data for your balance' : 'Sold out';
                  return (
                    <TouchableOpacity key={r.mint} activeOpacity={0.7} onPress={() => onTokenPress && onTokenPress(r)} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 13, borderTopWidth: 1, borderTopColor: '#1c1c1c' }}>
                      {r.logo ? (
                        <Image source={{ uri: r.logo }} style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: '#222' }} />
                      ) : (
                        <View style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: '#222', alignItems: 'center', justifyContent: 'center' }}>
                          <Text style={{ color: '#fff', fontWeight: 'bold' }}>{r.symbol.slice(0, 1)}</Text>
                        </View>
                      )}
                      <View style={{ flex: 1, marginLeft: 12 }}>
                        <Text style={{ color: '#fff', fontWeight: 'bold', fontSize: 15 }}>{r.symbol}</Text>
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
        )}
      </View>
    </Modal>
  );
}
