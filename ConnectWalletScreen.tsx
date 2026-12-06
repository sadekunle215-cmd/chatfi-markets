import React, { useEffect, useState } from 'react';
import { Modal, View, Text, TouchableOpacity, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import bs58 from 'bs58';
import nacl from 'tweetnacl';
import * as SecureStore from 'expo-secure-store';
import { Buffer } from 'buffer';
import { transact } from '@solana-mobile/mobile-wallet-adapter-protocol-web3js';

// Connects an external Solana wallet (Seeker, Phantom, Solflare...) through Mobile Wallet Adapter.
// The wallet signs a short message and the ed25519 signature is verified here against the wallet's
// own address. The linked wallet is kept in secure storage until the user disconnects it.
const IDENTITY = { name: 'ChatFi', uri: 'https://chatfi.pro', icon: 'favicon.ico' };
const KEY = 'chatfi_ext_wallet';
type Conn = { address: string; authToken: string };
let cache: Conn | null = null;

function addrBytes(a: string): Uint8Array | null {
  try { const b = Buffer.from(a, 'base64'); if (b.length === 32) return new Uint8Array(b); } catch (e) {}
  try { const b = bs58.decode(a); if (b.length === 32) return new Uint8Array(b); } catch (e) {}
  return null;
}
// The wallet may hand the signed payload back as bytes or as base64 text.
function toBytes(x: any): Uint8Array | null {
  try {
    if (!x) return null;
    if (typeof x === 'string') return new Uint8Array(Buffer.from(x, 'base64'));
    if (x instanceof Uint8Array) return x;
    if (Array.isArray(x) || typeof x.length === 'number') return new Uint8Array(x);
  } catch (e) {}
  return null;
}
// MWA returns message+signature (64 bytes appended), some wallets return only the signature.
function verify(payload: Uint8Array, signed: Uint8Array, pub: Uint8Array): boolean {
  try {
    let sig: Uint8Array;
    if (signed.length === 64) sig = signed;
    else if (signed.length === payload.length + 64) {
      for (let i = 0; i < payload.length; i++) if (signed[i] !== payload[i]) return false;
      sig = signed.slice(payload.length);
    } else return false;
    return nacl.sign.detached.verify(payload, sig, pub);
  } catch (e) { return false; }
}
const short = (s: string) => s.slice(0, 4) + '...' + s.slice(-4);

export default function ConnectWalletScreen({ visible, onClose, onViewPnl }: {
  visible: boolean; onClose: () => void; onViewPnl: (address: string) => void;
}) {
  const [conn, setConn] = useState<Conn | null>(cache);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (cache) return;
    SecureStore.getItemAsync(KEY).then((v) => {
      if (!v) return;
      try { const c = JSON.parse(v); if (c && c.address) { cache = c; setConn(c); } } catch (e) {}
    }).catch(() => {});
  }, []);

  const connect = async () => {
    setBusy(true); setErr('');
    try {
      const nonce = Array.from({ length: 8 }, () => Math.floor(Math.random() * 16).toString(16)).join('');
      const msg = 'ChatFi wants to link this wallet.\nNonce ' + nonce + '\n' + new Date().toISOString();
      const payload = new Uint8Array(Buffer.from(msg, 'utf8'));
      const out = await transact(async (wallet: any) => {
        const auth = await wallet.authorize({ cluster: 'mainnet-beta', chain: 'solana:mainnet', identity: IDENTITY } as any);
        const acc = auth.accounts[0];
        const signed = await wallet.signMessages({ addresses: [acc.address], payloads: [payload] });
        const raw = signed && (Array.isArray(signed) ? signed[0] : (signed.signed_payloads || signed.signedPayloads || [])[0]);
        const sp = toBytes(raw);
        let pub = addrBytes(acc.address);
        if (!pub && acc.publicKey && acc.publicKey.toBytes) pub = new Uint8Array(acc.publicKey.toBytes());
        const ok = !!sp && !!pub && verify(payload, sp, pub);
        const dbg = 'got ' + (raw === undefined ? 'nothing' : typeof raw) + ', length ' + (sp ? sp.length : 0) + ', expected ' + (payload.length + 64);
        return { ok, address: pub ? bs58.encode(pub) : '', authToken: auth.auth_token, dbg };
      });
      if (!out.ok) {
        setErr('The wallet did not return a valid signature for its address, so it was not linked. (' + ((out as any).dbg || '') + ')');
      } else {
        const c = { address: out.address, authToken: out.authToken };
        cache = c; setConn(c);
        try { await SecureStore.setItemAsync(KEY, JSON.stringify(c)); } catch (e) {}
      }
    } catch (e: any) {
      const t = String((e && e.message) || e || '');
      setErr(/not found|no wallet|activity/i.test(t)
        ? 'No wallet app answered. Install a Solana wallet such as Seeker, Phantom or Solflare and try again.'
        : t.slice(0, 160) || 'Could not connect.');
    }
    setBusy(false);
  };

  const disconnect = async () => {
    const c = conn; cache = null; setConn(null); setErr('');
    try { await SecureStore.deleteItemAsync(KEY); } catch (e) {}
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
          Link a Seeker, Phantom or Solflare wallet through Mobile Wallet Adapter. The wallet signs a short message and ChatFi checks the signature against the wallet address. ChatFi never sees your keys.
        </Text>

        {conn ? (
          <View style={{ marginTop: 22, backgroundColor: '#0d0d0d', borderRadius: 16, borderWidth: 1, borderColor: '#1f1f1f', padding: 16 }}>
            <Text style={{ color: '#8a8a8a', fontSize: 12 }}>Connected wallet</Text>
            <Text style={{ color: '#fff', fontSize: 18, fontWeight: '700', marginTop: 4 }}>{short(conn.address)}</Text>
            <Text style={{ color: '#fff', fontSize: 13, marginTop: 6 }}>Signature verified for this address</Text>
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
