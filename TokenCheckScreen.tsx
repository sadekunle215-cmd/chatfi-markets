import React, { useEffect, useState } from 'react';
import { View, Modal, TouchableOpacity, ScrollView, Image } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Text from '../components/shared/AppText';
import TextInput from '../components/shared/AppTextInput';
import QRScanModal from '../components/shared/QRScanModal';
import DotField from '../components/shared/DotField';
import { Pulse, Bone } from './Skeleton';
import { extractMint, fetchTokenCheck, TokenCheckResult, Level } from './tokenCheck';

const MUTED = '#9ca3af';
const FG: Record<Level, string> = { good: '#C7F284', caution: '#fbbf24', risk: '#ff8080', unknown: '#9ca3af' };
const BG: Record<Level, string> = { good: '#1c2f20', caution: '#2f2610', risk: '#321c1c', unknown: '#161616' };
const WORD: Record<Level, string> = { good: 'Good', caution: 'Caution', risk: 'Risk', unknown: 'Unknown' };

function Loading() {
  return (
    <Pulse>
      <View style={{ padding: 16 }}>
        <Bone h={56} r={28} style={{ backgroundColor: '#141414' }} />
        <Bone h={90} r={20} style={{ backgroundColor: '#141414', marginTop: 14 }} />
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <View key={i} style={{ paddingVertical: 14, borderTopWidth: 1, borderTopColor: '#1c1c1c', marginTop: i === 0 ? 14 : 0 }}>
            <Bone w={120} h={13} />
            <Bone w={220} h={10} style={{ marginTop: 8 }} />
          </View>
        ))}
      </View>
    </Pulse>
  );
}

export default function TokenCheckScreen({ visible, onClose, onBuy, initialMint }: {
  visible: boolean; onClose: () => void; onBuy?: (mint: string, symbol: string) => void; initialMint?: string;
}) {
  const [phase, setPhase] = useState<'idle' | 'loading' | 'done' | 'error'>('idle');
  const [res, setRes] = useState<TokenCheckResult | null>(null);
  const [err, setErr] = useState('');
  const [text, setText] = useState('');
  const [scanOpen, setScanOpen] = useState(false);

  const run = async (raw: string) => {
    const mint = extractMint(raw);
    if (!mint) { setErr('That does not look like a token address.'); setPhase('error'); return; }
    setPhase('loading'); setRes(null);
    try { setRes(await fetchTokenCheck(mint)); setPhase('done'); }
    catch (e: any) { setErr(e?.message || 'Could not check this token.'); setPhase('error'); }
  };

  useEffect(() => {
    if (!visible) return;
    setPhase('idle'); setText(''); setRes(null); setErr('');
    if (initialMint) run(initialMint);
  }, [visible]);

  const btn = { height: 52, borderRadius: 26, alignItems: 'center' as const, justifyContent: 'center' as const, paddingHorizontal: 22 };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: '#000' }}>
        <DotField fadeHeight={560} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingTop: 44, paddingBottom: 8 }}>
          <TouchableOpacity onPress={onClose} accessibilityLabel="Close" style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: '#161616', alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="arrow-back" size={22} color="#fff" />
          </TouchableOpacity>
          <Text style={{ color: '#fff', fontSize: 20, fontWeight: '700' }}>Token check</Text>
        </View>

        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
          {phase === 'idle' && (
            <View style={{ gap: 14 }}>
              <TouchableOpacity onPress={() => setScanOpen(true)} style={[btn, { backgroundColor: '#fff', flexDirection: 'row', gap: 10 }]}>
                <Ionicons name="scan-outline" size={22} color="#000" />
                <Text style={{ color: '#000', fontSize: 16, fontWeight: '700' }}>Scan a token QR code</Text>
              </TouchableOpacity>
              <Text style={{ color: MUTED, textAlign: 'center', fontSize: 12 }}>OR</Text>
              <TextInput
                style={{ backgroundColor: '#111', borderRadius: 16, minHeight: 52, paddingHorizontal: 16, color: '#fff', fontSize: 15 }}
                value={text} onChangeText={setText} placeholder="Paste a token address" placeholderTextColor={MUTED}
                autoCapitalize="none" autoCorrect={false}
              />
              <TouchableOpacity disabled={!text.trim()} onPress={() => run(text)} style={[btn, { backgroundColor: '#161616', opacity: text.trim() ? 1 : 0.4 }]}>
                <Text style={{ color: '#fff', fontSize: 16, fontWeight: '700' }}>Check token</Text>
              </TouchableOpacity>
              <View style={{ backgroundColor: '#111', borderRadius: 20, padding: 16 }}>
                <Text style={{ color: MUTED, fontSize: 13, lineHeight: 19 }}>
                  Before you buy, ChatFi checks the token for you: how much can be sold, who holds it, and whether the creator can still change it. Market data by CoinGecko.
                </Text>
              </View>
            </View>
          )}

          {phase === 'loading' && <Loading />}

          {phase === 'error' && (
            <View style={{ gap: 14, alignItems: 'center', paddingTop: 30 }}>
              <Text style={{ color: '#fff', fontSize: 16, textAlign: 'center' }}>{err}</Text>
              <TouchableOpacity onPress={() => setPhase('idle')} style={[btn, { backgroundColor: '#161616' }]}>
                <Text style={{ color: '#fff', fontSize: 16, fontWeight: '700' }}>Try again</Text>
              </TouchableOpacity>
            </View>
          )}

          {phase === 'done' && res && (
            <View style={{ gap: 14 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                {res.imageUrl ? <Image source={{ uri: res.imageUrl }} style={{ width: 48, height: 48, borderRadius: 24 }} /> : <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: '#1f2937' }} />}
                <View style={{ flex: 1 }}>
                  <Text style={{ color: '#fff', fontSize: 20, fontWeight: '800' }}>{res.symbol}</Text>
                  <Text style={{ color: MUTED, fontSize: 12 }} numberOfLines={1}>{res.name}</Text>
                </View>
              </View>
              <View style={{ backgroundColor: BG[res.verdict.level], borderRadius: 20, padding: 16 }}>
                <Text style={{ color: FG[res.verdict.level], fontSize: 18, fontWeight: '800' }}>{res.verdict.title}</Text>
                <Text style={{ color: '#e5e7eb', fontSize: 14, lineHeight: 20, marginTop: 6 }}>{res.verdict.summary}</Text>
              </View>
              <View style={{ backgroundColor: '#111', borderRadius: 20, paddingHorizontal: 16 }}>
                {res.checks.map((c, i) => (
                  <View key={c.id} style={{ paddingVertical: 12, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: '#1f1f1f' }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Text style={{ color: '#fff', fontSize: 14, fontWeight: '700', flex: 1 }}>{c.label}</Text>
                      <Text style={{ color: '#fff', fontSize: 13 }}>{c.value}</Text>
                      <View style={{ backgroundColor: BG[c.level], borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 }}>
                        <Text style={{ color: FG[c.level], fontSize: 11, fontWeight: '700' }}>{WORD[c.level]}</Text>
                      </View>
                    </View>
                    <Text style={{ color: MUTED, fontSize: 13, lineHeight: 18, marginTop: 3 }}>{c.meaning}</Text>
                  </View>
                ))}
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}><Image source={require('../../assets/logos/coingecko.png')} style={{ width: 20, height: 20, borderRadius: 10 }} /><Text style={{ color: MUTED, fontSize: 12 }}>Market data by CoinGecko</Text></View>
              {onBuy && (
                <TouchableOpacity onPress={() => { onClose(); onBuy(res.mint, res.symbol); }} style={[btn, { backgroundColor: '#fff' }]}>
                  <Text style={{ color: '#000', fontSize: 16, fontWeight: '700' }}>Buy {res.symbol}</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity onPress={() => setPhase('idle')} style={[btn, { backgroundColor: '#161616' }]}>
                <Text style={{ color: '#fff', fontSize: 16, fontWeight: '700' }}>Check another token</Text>
              </TouchableOpacity>
            </View>
          )}
        </ScrollView>

        <QRScanModal visible={scanOpen} onScan={(d) => run(d)} onClose={() => setScanOpen(false)} />
      </View>
    </Modal>
  );
}
