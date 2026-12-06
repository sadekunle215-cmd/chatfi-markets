import React from 'react';
import { Text, Linking, Image } from 'react-native';

// CoinGecko attribution, worded and linked per https://brand.coingecko.com/resources/attribution-guide
// The CoinGecko logo is the official one, shown unmodified.
export default function Attribution({ onchain = false }: { onchain?: boolean }) {
  const url = onchain
    ? 'https://www.geckoterminal.com/?utm_source=chatfi&utm_medium=referral'
    : 'https://www.coingecko.com/en/api?utm_source=chatfi&utm_medium=referral';
  return (
    <Text onPress={() => Linking.openURL(url).catch(() => {})} style={{ color: '#8a8a8a', textDecorationLine: 'underline' }}>
      {!onchain && <Image source={require('../../assets/logos/coingecko.png')} style={{ width: 14, height: 14 }} />}
      {!onchain && '  '}
      {onchain ? 'On-chain data provided by GeckoTerminal' : 'Data provided by CoinGecko'}
    </Text>
  );
}
