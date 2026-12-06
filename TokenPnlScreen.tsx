import React, { useEffect, useState } from 'react';
import { View, Modal, TouchableOpacity, ScrollView, Image } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Text from '../components/shared/AppText';
import Attribution from './Attribution';
import { PnlRaw, PnlRow } from './pnl';
import { fetchTokenCheck, TokenCheckResult } from './tokenCheck';

const GREEN = '#6fd08c', RED = '#f87171', AMBER = '#f5c451', MUTED = '#8a8a8a';
const usd = (n: number) => (n < 0 ? '-' : n > 0 ? '+' : '') + '$' + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const col = (n: number) => (n > 0.005 ? GREEN : n < -0.005 ? RED : '#fff');
const px = (n: number) => '$' + (n >= 1 ? n.toLocaleString('en-US', { maximumFractionDigits: 2 }) : String(+n.toPrecision(3)));
const day = (ms: number) => new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const lvl = (l: string) => (l === 'risk' ? RED : l === 'caution' ? AMBER : l === 'good' ? GREEN : MUTED);

export default function TokenPnlScreen({ visible, row, raw, group, onClose, onTrade, onDetails }: {
  visible: boolean; row: PnlRow | null; raw: PnlRaw | null; group?: string;
  onClose: () => void; onTrade?: (r: PnlRow) => void; onDetails?: (r: PnlRow) => void;
}) {
  const [chk, setChk] = useState<TokenCheckResult | null>(null);
  const [chkErr, setChkErr] = useState(false);

  useEffect(() => {
    if (!visible || !row) return;
    let dead = false;
    setChk(null); setChkErr(false);
    fetchTokenCheck(row.mint).then((r) => { if (!dead) setChk(r); }).catch(() => { if (!dead) setChkErr(true); });
    return () => { dead = true; };
  }, [visible, row && row.mint]);

  if (!row) return null;
  const net = row.unrealized + row.realized;
  const sales = (raw ? raw.realized.filter((x) => x.mint === row.mint) : []).slice(-8).reverse();
  const buys = (raw ? raw.lots[row.mint] || [] : []).slice(-8).reverse();

  const Stat = ({ k, v, c }: { k: string; v: string; c?: string }) => (
    <View style={{ width: '48%', backgroundColor: '#141414', borderRadius: 16, padding: 14, marginBottom: 10 }}>
      <Text style={{ color: MUTED, fontSize: 12 }}>{k}</Text>
      <Text style={{ color: c || '#fff', fontWeight: 'bold', fontSize: 16, marginTop: 4 }}>{v}</Text>
    </View>
  );

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" statusBarTranslucent onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: '#000', paddingTop: 48 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingBottom: 12 }}>
          <TouchableOpacity onPress={onClose} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}>
            <Ionicons name="chevron-back" size={26} color="#fff" />
          </TouchableOpacity>
          <Text style={{ color: '#fff', fontSize: 18, fontWeight: 'bold', marginLeft: 8 }}>{row.symbol} PnL</Text>
        </View>

        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 120 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            {row.logo ? <Image source={{ uri: row.logo }} style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: '#222' }} /> : (
              <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: '#222', alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ color: '#fff', fontWeight: 'bold', fontSize: 20 }}>{row.symbol.slice(0, 1)}</Text>
              </View>
            )}
            <View style={{ marginLeft: 14, flex: 1 }}>
              <Text style={{ color: MUTED, fontSize: 12 }}>{group && group !== 'Other' ? group : 'Total profit and loss'}</Text>
              <Text style={{ color: col(net), fontSize: 30, fontWeight: 'bold' }}>{usd(net)}</Text>
            </View>
          </View>

          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', marginTop: 18 }}>
            <Stat k="Average buy" v={row.avgBuy != null ? px(row.avgBuy) : '-'} />
            <Stat k="Price now" v={row.price != null ? px(row.price) : '-'} />
            <Stat k="Unrealized" v={usd(row.unrealized)} c={col(row.unrealized)} />
            <Stat k="Realized" v={usd(row.realized)} c={col(row.realized)} />
          </View>

          <View style={{ backgroundColor: '#141414', borderRadius: 16, padding: 14, marginTop: 6 }}>
            <Text style={{ color: '#fff', fontWeight: 'bold' }}>Risk check</Text>
            {!chk && !chkErr ? <Text style={{ color: MUTED, marginTop: 6 }}>Checking this token...</Text> : null}
            {chkErr ? <Text style={{ color: MUTED, marginTop: 6 }}>Could not check this token right now.</Text> : null}
            {chk ? (
              <View style={{ marginTop: 8 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: lvl(chk.verdict.level), marginRight: 8 }} />
                  <Text style={{ color: lvl(chk.verdict.level), fontWeight: 'bold' }}>{chk.verdict.title}</Text>
                </View>
                <Text style={{ color: MUTED, fontSize: 13, lineHeight: 19, marginTop: 6 }}>{chk.verdict.summary}</Text>
                {chk.checks.slice(0, 4).map((c) => (
                  <View key={c.id} style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 }}>
                    <Text style={{ color: '#cfcfcf', fontSize: 13 }}>{c.label}</Text>
                    <Text style={{ color: lvl(c.level), fontSize: 13 }}>{c.value}</Text>
                  </View>
                ))}
              </View>
            ) : null}
          </View>

          {buys.length > 0 ? (
            <View style={{ marginTop: 20 }}>
              <Text style={{ color: '#fff', fontWeight: 'bold', marginBottom: 6 }}>Open buys</Text>
              {buys.map((b, i) => (
                <View key={i} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 9, borderTopWidth: 1, borderTopColor: '#1c1c1c' }}>
                  <Text style={{ color: MUTED }}>{day(b.t)}</Text>
                  <Text style={{ color: '#fff' }}>{px(b.qty > 0 ? b.cost / b.qty : 0)} avg · {'$' + b.cost.toFixed(2)}</Text>
                </View>
              ))}
            </View>
          ) : null}

          {sales.length > 0 ? (
            <View style={{ marginTop: 20 }}>
              <Text style={{ color: '#fff', fontWeight: 'bold', marginBottom: 6 }}>Sales</Text>
              {sales.map((s, i) => (
                <View key={i} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 9, borderTopWidth: 1, borderTopColor: '#1c1c1c' }}>
                  <Text style={{ color: MUTED }}>{day(s.t)}</Text>
                  <Text style={{ color: col(s.pnl), fontWeight: 'bold' }}>{usd(s.pnl)}</Text>
                </View>
              ))}
            </View>
          ) : null}

          {onDetails ? (
            <TouchableOpacity onPress={() => onDetails(row)} style={{ alignItems: 'center', marginTop: 22 }}>
              <Text style={{ color: '#cfcfcf', textDecorationLine: 'underline' }}>View token details</Text>
            </TouchableOpacity>
          ) : null}
          <View style={{ alignItems: 'center', marginTop: 14 }}><Attribution /></View>
        </ScrollView>

        {onTrade ? (
          <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: 16, backgroundColor: '#000', borderTopWidth: 1, borderTopColor: '#1c1c1c' }}>
            <TouchableOpacity onPress={() => onTrade(row)} activeOpacity={0.85} style={{ backgroundColor: '#fff', borderRadius: 999, paddingVertical: 16, alignItems: 'center' }}>
              <Text style={{ color: '#000', fontWeight: 'bold', fontSize: 16 }}>Trade {row.symbol}</Text>
            </TouchableOpacity>
          </View>
        ) : null}
      </View>
    </Modal>
  );
}
