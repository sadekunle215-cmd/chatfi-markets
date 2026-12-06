import React, { useCallback, useEffect, useState } from 'react';
import Attribution from './Attribution';
import { View, Modal, TouchableOpacity, ScrollView, TextInput, Switch, KeyboardAvoidingView, Platform, Image } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Text from '../components/shared/AppText';
import { HeldToken, SOL_MINT, SOL_LOGO } from './pnl';
import { Pulse, Bone } from './Skeleton';

const API = 'https://pay.chatfi.pro/api/app/price-alerts';
const MUTED = '#8a8a8a', GREEN = '#6fd08c', RED = '#f87171';
type Alert = { id: string; mint: string; symbol: string; direction: 'above' | 'below'; target: number; enabled: boolean; fired: boolean; firedPrice: number | null };
const amount = (n: number) => (n >= 1000 ? Math.round(n).toLocaleString('en-US') : String(+n.toPrecision(5)));
const px = (n: number) => '$' + (n >= 1 ? n.toLocaleString('en-US', { maximumFractionDigits: 2 }) : String(+n.toPrecision(3)));

async function call(method: string, qs = '', body?: any) {
  const r = await fetch(API + qs, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const d: any = await r.json().catch(() => null);
  if (!r.ok) throw new Error(d?.error || 'Something went wrong');
  return d;
}

function Logo({ uri, label, size }: { uri?: string | null; label: string; size: number }) {
  return uri ? (
    <Image source={{ uri }} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: '#262626' }} />
  ) : (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: '#262626', alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: '#fff', fontWeight: 'bold', fontSize: size * 0.4 }}>{(label || '?').slice(0, 1)}</Text>
    </View>
  );
}

export default function AlertsScreen({ visible, onClose, tokens, solBalance }: { visible: boolean; onClose: () => void; tokens: HeldToken[]; solBalance: number }) {
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');
  const [sel, setSel] = useState('');
  const [dir, setDir] = useState<'above' | 'below'>('above');
  const [target, setTarget] = useState('');
  const [busy, setBusy] = useState(false);

  const list: HeldToken[] = [
    ...(solBalance > 0 ? [{ mint: SOL_MINT, symbol: 'SOL', amount: solBalance, price: 0, logoURI: SOL_LOGO }] : []),
    ...tokens.filter(t => t.mint && t.amount > 0 && t.symbol !== 'SOL'),
  ];
  const chosen = list.find(t => t.mint === sel);
  const logoOf = (mint: string) => (mint === SOL_MINT ? SOL_LOGO : tokens.find(t => t.mint === mint)?.logoURI || null);

  const load = useCallback(async () => {
    setLoading(true); setErr('');
    try { setAlerts((await call('GET')).alerts || []); } catch (e: any) { setErr(e.message); }
    setLoading(false);
  }, []);
  useEffect(() => { if (visible) load(); }, [visible]);
  useEffect(() => { if (visible && !sel && list[0]) setSel(list[0].mint); }, [visible, list.length]);

  const create = async () => {
    const n = Number(target);
    if (!chosen || !(n > 0)) { setErr('Pick a token and enter a target price'); return; }
    setBusy(true); setErr('');
    try {
      const d = await call('POST', '', { mint: chosen.mint, symbol: chosen.symbol, direction: dir, target: n });
      setAlerts(a => [d.alert, ...a]); setTarget('');
    } catch (e: any) { setErr(e.message); }
    setBusy(false);
  };
  const toggle = async (a: Alert, on: boolean) => {
    setAlerts(l => l.map(x => x.id === a.id ? { ...x, enabled: on, fired: on ? false : x.fired } : x));
    try { await call('PATCH', '', { id: a.id, enabled: on }); } catch (e: any) { setErr(e.message); load(); }
  };
  const remove = async (a: Alert) => {
    setAlerts(l => l.filter(x => x.id !== a.id));
    try { await call('DELETE', '?id=' + encodeURIComponent(a.id)); } catch (e: any) { setErr(e.message); load(); }
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" statusBarTranslucent onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: '#000', paddingTop: 48 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingBottom: 12 }}>
          <TouchableOpacity onPress={onClose} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}>
            <Ionicons name="chevron-back" size={26} color="#fff" />
          </TouchableOpacity>
          <Text style={{ color: '#fff', fontSize: 18, fontWeight: 'bold', marginLeft: 8 }}>Price alerts</Text>
        </View>
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
          <View style={{ backgroundColor: '#141414', borderRadius: 20, padding: 16 }}>
            <Text style={{ color: '#fff', fontWeight: 'bold', fontSize: 16, marginBottom: 12 }}>New alert</Text>
            <Text style={{ color: MUTED, fontSize: 12, marginBottom: 8 }}>Choose a token you hold</Text>
            <ScrollView style={{ maxHeight: 230, marginBottom: 12 }} nestedScrollEnabled showsVerticalScrollIndicator={false}>
              {list.map(t => {
                const on = t.mint === sel;
                const usd = t.price > 0 ? t.amount * t.price : 0;
                return (
                  <TouchableOpacity key={t.mint} onPress={() => setSel(t.mint)} activeOpacity={0.8}
                    style={{ flexDirection: 'row', alignItems: 'center', padding: 10, marginBottom: 8, borderRadius: 14, borderWidth: 1.5, borderColor: on ? '#fff' : '#262626', backgroundColor: '#1a1a1a' }}>
                    <Logo uri={t.logoURI} label={t.symbol} size={36} />
                    <View style={{ flex: 1, marginLeft: 12 }}>
                      <Text style={{ color: '#fff', fontWeight: 'bold', fontSize: 15 }}>{t.symbol}</Text>
                      <Text style={{ color: MUTED, fontSize: 12 }}>{amount(t.amount)} {t.symbol}{usd >= 0.01 ? ' · ≈ $' + usd.toLocaleString('en-US', { maximumFractionDigits: 2 }) : ''}</Text>
                    </View>
                    <Ionicons name={on ? 'radio-button-on' : 'radio-button-off'} size={20} color={on ? '#fff' : '#555'} />
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
            <View style={{ flexDirection: 'row', marginBottom: 12 }}>
              {(['above', 'below'] as const).map(d => {
                const on = dir === d;
                const c = d === 'above' ? GREEN : RED;
                return (
                  <TouchableOpacity key={d} onPress={() => setDir(d)} style={{ flex: 1, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', paddingVertical: 10, borderRadius: 12, marginRight: d === 'above' ? 8 : 0, backgroundColor: on ? '#fff' : '#222' }}>
                    <Ionicons name={d === 'above' ? 'arrow-up-circle' : 'arrow-down-circle'} size={20} color={c} />
                    <Text style={{ color: on ? '#000' : '#9a9a9a', fontWeight: '700', marginLeft: 6 }}>{d === 'above' ? 'Goes above' : 'Drops below'}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            <TextInput value={target} onChangeText={setTarget} keyboardType="decimal-pad" placeholder="Target price in USD" placeholderTextColor="#666"
              style={{ backgroundColor: '#0c0c0c', color: '#fff', borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, marginBottom: 12 }} />
            <TouchableOpacity onPress={create} disabled={busy} style={{ backgroundColor: '#fff', borderRadius: 14, paddingVertical: 14, alignItems: 'center', opacity: busy ? 0.5 : 1 }}>
              <Text style={{ color: '#000', fontWeight: 'bold', fontSize: 16 }}>Create alert</Text>
            </TouchableOpacity>
            {!!err && <Text style={{ color: RED, marginTop: 10, fontSize: 13 }}>{err}</Text>}
          </View>

          <Text style={{ color: '#fff', fontWeight: 'bold', fontSize: 16, marginTop: 22, marginBottom: 6 }}>Your alerts</Text>
          {loading && (
            <Pulse>
              {[0, 1, 2].map(i => (
                <View key={i} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 14, borderTopWidth: 1, borderTopColor: '#1c1c1c' }}>
                  <Bone w={38} h={38} r={19} />
                  <View style={{ flex: 1, marginLeft: 12 }}>
                    <Bone w={130} h={13} />
                    <Bone w={80} h={10} style={{ marginTop: 8 }} />
                  </View>
                  <Bone w={46} h={26} r={13} />
                </View>
              ))}
            </Pulse>
          )}
          {!loading && alerts.length === 0 && <Text style={{ color: MUTED, marginTop: 8 }}>No alerts yet.</Text>}
          {!loading && alerts.map(a => (
            <View key={a.id} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 13, borderTopWidth: 1, borderTopColor: '#1c1c1c' }}>
              <Logo uri={logoOf(a.mint)} label={a.symbol} size={38} />
              <View style={{ flex: 1, marginLeft: 12 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <Text style={{ color: '#fff', fontWeight: 'bold' }}>{a.symbol}</Text>
                  <Ionicons name={a.direction === 'above' ? 'arrow-up-circle' : 'arrow-down-circle'} size={18} color={a.direction === 'above' ? GREEN : RED} style={{ marginLeft: 8, marginRight: 4 }} />
                  <Text style={{ color: a.direction === 'above' ? GREEN : RED, fontWeight: 'bold' }}>{px(a.target)}</Text>
                </View>
                <Text style={{ color: MUTED, fontSize: 12, marginTop: 2 }}>
                  {a.fired ? 'Triggered' + (a.firedPrice ? ' at ' + px(a.firedPrice) : '') + '. Switch on to re-arm.' : a.enabled ? 'Watching' : 'Off'}
                </Text>
              </View>
              <Switch value={a.enabled} onValueChange={(v) => toggle(a, v)} trackColor={{ false: '#2a2a2a', true: '#fff' }} thumbColor={a.enabled ? '#000' : '#8a8a8a'} />
              <TouchableOpacity onPress={() => remove(a)} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} style={{ marginLeft: 12 }}>
                <Ionicons name="trash-outline" size={18} color={MUTED} />
              </TouchableOpacity>
            </View>
          ))}
          <Text style={{ color: '#6d6d6d', fontSize: 12, textAlign: 'center', marginTop: 24, lineHeight: 18 }}>
            Checked every few minutes. You get a notification when the price is crossed.</Text>
<View style={{ alignItems: 'center', marginTop: 8 }}><Attribution /></View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}
