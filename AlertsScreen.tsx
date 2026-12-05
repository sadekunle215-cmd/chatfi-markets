import React, { useCallback, useEffect, useState } from 'react';
import { View, Modal, TouchableOpacity, ScrollView, ActivityIndicator, TextInput, Switch, KeyboardAvoidingView, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Text from '../components/shared/AppText';
import { HeldToken, SOL_MINT } from './pnl';

const API = 'https://pay.chatfi.pro/api/app/price-alerts';
const MUTED = '#8a8a8a';
type Alert = { id: string; mint: string; symbol: string; direction: 'above' | 'below'; target: number; enabled: boolean; fired: boolean; firedPrice: number | null };
const px = (n: number) => '$' + (n >= 1 ? n.toLocaleString('en-US', { maximumFractionDigits: 2 }) : String(+n.toPrecision(3)));

async function call(method: string, qs = '', body?: any) {
  const r = await fetch(API + qs, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const d: any = await r.json().catch(() => null);
  if (!r.ok) throw new Error(d?.error || 'Something went wrong');
  return d;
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
    ...(solBalance > 0 ? [{ mint: SOL_MINT, symbol: 'SOL', amount: solBalance, price: 0 }] : []),
    ...tokens.filter(t => t.mint && t.amount > 0 && t.symbol !== 'SOL'),
  ];
  const chosen = list.find(t => t.mint === sel);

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
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
              {list.map(t => (
                <TouchableOpacity key={t.mint} onPress={() => setSel(t.mint)} style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, marginRight: 8, backgroundColor: t.mint === sel ? '#fff' : '#222' }}>
                  <Text style={{ color: t.mint === sel ? '#000' : '#9a9a9a', fontWeight: '700' }}>{t.symbol}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <View style={{ flexDirection: 'row', marginBottom: 12 }}>
              {(['above', 'below'] as const).map(d => (
                <TouchableOpacity key={d} onPress={() => setDir(d)} style={{ flex: 1, paddingVertical: 10, alignItems: 'center', borderRadius: 12, marginRight: d === 'above' ? 8 : 0, backgroundColor: dir === d ? '#fff' : '#222' }}>
                  <Text style={{ color: dir === d ? '#000' : '#9a9a9a', fontWeight: '700' }}>{d === 'above' ? 'Goes above' : 'Drops below'}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <TextInput value={target} onChangeText={setTarget} keyboardType="decimal-pad" placeholder="Target price in USD" placeholderTextColor="#666"
              style={{ backgroundColor: '#0c0c0c', color: '#fff', borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, marginBottom: 12 }} />
            <TouchableOpacity onPress={create} disabled={busy} style={{ backgroundColor: '#fff', borderRadius: 14, paddingVertical: 14, alignItems: 'center', opacity: busy ? 0.5 : 1 }}>
              <Text style={{ color: '#000', fontWeight: 'bold', fontSize: 16 }}>Create alert</Text>
            </TouchableOpacity>
            {!!err && <Text style={{ color: '#f87171', marginTop: 10, fontSize: 13 }}>{err}</Text>}
          </View>

          <Text style={{ color: '#fff', fontWeight: 'bold', fontSize: 16, marginTop: 22, marginBottom: 6 }}>Your alerts</Text>
          {loading && <ActivityIndicator color="#fff" style={{ marginTop: 16 }} />}
          {!loading && alerts.length === 0 && <Text style={{ color: MUTED, marginTop: 8 }}>No alerts yet.</Text>}
          {alerts.map(a => (
            <View key={a.id} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 13, borderTopWidth: 1, borderTopColor: '#1c1c1c' }}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: '#fff', fontWeight: 'bold' }}>{a.symbol} {a.direction} {px(a.target)}</Text>
                <Text style={{ color: MUTED, fontSize: 12 }}>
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
            Checked every few minutes. You get a notification when the price is crossed.{'\n'}Prices by CoinGecko.
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}
