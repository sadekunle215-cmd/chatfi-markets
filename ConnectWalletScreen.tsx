import React, { useState } from 'react';
import { Modal, View, Text, TouchableOpacity, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import bs58 from 'bs58';
import { Buffer } from 'buffer';
import { transact } from '@solana-mobile/mobile-wallet-adapter-protocol';

// Connects an external Solana wallet (Seeker, Phantom, Solflare...) through Mobile Wallet Adapter,
// asks it to sign a short message, then lets the user view profit and loss for that address.
const IDENTITY = { name: 'ChatFi', uri: 'https://chatfi.pro', icon: 'favicon.ico' };
let saved: { address: string; authToken: string; signed: boolean } | null = null;

function toBase58(a: string): string {
  try { const b = Buffer.from(a, 'base64'); if (b.length === 32) return bs58.encode(b); } catch (e) {}
  return a;
}
const short = (s: string) => s.slice(0, 4) + '...' + s.slice(-4);

export default function ConnectWalletScreen({ visible, onClose, onViewPnl }: {
  visible: boolean; onClose: () => void; onViewPnl: (address: string) => void;
}) {
  const [conn, setConn] = useState(saved);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const set = (c: typeof saved) => { saved = c; setConn(c); };

  const connect = async () => {
    setBusy(true); setErr('');
    try {
      const msg = 'ChatFi wants to link this wallet.\n' + new Date().toISOString();
      const payload = new Uint8Array(Buffer.from(msg, 'utf8'));
      const out = await transact(async (wallet: any) => {
        const auth = await wallet.authorize({ cluster: 'mainnet-beta', chain: 'solana:mainnet', identity: IDENTITY } as any);
        const acc = auth.accounts[0];
        const signed = await wallet.signMessages({ addresses: [acc.address], payloads: [payload] });
        const sp = signed && (signed.signed_payloads || signed)[0];
        const ok = !!sp && sp.length >= payload.length + 64;
        return { address: toBase58(acc.address), authToken: auth.auth_token, signed: ok };
      });
      set(out);
    } catch (e: any) {
      const t = String((e && e.message) || e || '');
      setErr(/not found|no wallet|activity/i.test(t)
        ? 'No wallet app answered. Install a Solana wallet such as Seeker, Phantom or Solflare and try again.'
        : t.slice(0, 160) || 'Could not connect.');
    }
    setBusy(false);
  };

  const disconnect = async () => {
    const c = conn; set(null);
    if (!c) return;
    try { await transact(async (wallet: any) => { await wallet.deauthorize({ auth_token: c.authToken }); }); } catch (e) {}
  };

  const BTN = { backgroundColor: '#fff', borderRadius: 14, paddingVertical: 15, alignItems: 'center' as const, marginTop: 14 };
  const BTN2 = { borderWidth: 1, borderColor: '#2a2a2a', borderRadius: 14, paddingVertical: 15, alignItems: 'center' as const, marginTop: 10 };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" statusBarTranslucent onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: '#000', paddingTop: 54, paddingHorizontal: 20 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={{ color: '#fff', fontSize: 22, fontWeight: '800' }}>Connect a wallet</Text>
          <TouchableOpacity onPress={onClose} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}>
            <Ionicons name="close" size={26} color="#fff" />
          </TouchableOpacity>
        </View>
        <Text style={{ color: '#9a9a9a', fontSize: 14, lineHeight: 21, marginTop: 10 }}>
          Link a Seeker, Phantom or Solflare wallet through Mobile Wallet Adapter. The wallet signs a short message to show the address is yours. ChatFi never sees your keys.
        </Text>

        {conn ? (
          <View style={{ marginTop: 22, backgroundColor: '#0d0d0d', borderRadius: 16, borderWidth: 1, borderColor: '#1f1f1f', padding: 16 }}>
            <Text style={{ color: '#8a8a8a', fontSize: 12 }}>Connected wallet</Text>
            <Text style={{ color: '#fff', fontSize: 18, fontWeight: '700', marginTop: 4 }}>{short(conn.address)}</Text>
            <Text style={{ color: conn.signed ? '#fff' : '#8a8a8a', fontSize: 13, marginTop: 6 }}>
              {conn.signed ? 'Message signed by this wallet' : 'Connected, signature not returned'}
            </Text>
            <TouchableOpacity style={BTN} activeOpacity={0.85} onPress={() => { onClose(); setTimeout(() => onViewPnl(conn.address), 350); }}>
              <Text style={{ color: '#000', fontWeight: '800', fontSize: 15 }}>View profit and loss</Text>
            </TouchableOpacity>
            <TouchableOpacity style={BTN2} activeOpacity={0.85} onPress={disconnect}>
              <Text style={{ color: '#fff', fontWeight: '700', fontSize: 15 }}>Disconnect</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <TouchableOpacity style={[BTN, { marginTop: 24 }]} activeOpacity={0.85} onPress={connect} disabled={busy}>
            {busy ? <ActivityIndicator color="#000" /> : <Text style={{ color: '#000', fontWeight: '800', fontSize: 15 }}>Connect with Seeker or another wallet</Text>}
          </TouchableOpacity>
        )}
        {!!err && <Text style={{ color: '#ff6b6b', fontSize: 13, marginTop: 14, lineHeight: 19 }}>{err}</Text>}
      </View>
    </Modal>
  );
}
