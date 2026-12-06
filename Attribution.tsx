import React from 'react';
import { Text, View, Image, Linking, TouchableOpacity } from 'react-native';

// CoinGecko attribution, worded and linked per https://brand.coingecko.com/resources/attribution-guide
// The logo file has a white square behind the round logo, so it is cropped to the circle.
export default function Attribution({ onchain = false }: { onchain?: boolean }) {
  const url = onchain
    ? 'https://www.geckoterminal.com/?utm_source=chatfi&utm_medium=referral'
    : 'https://www.coingecko.com/en/api?utm_source=chatfi&utm_medium=referral';
  return (
    <TouchableOpacity activeOpacity={0.7} onPress={() => Linking.openURL(url).catch(() => {})}
      style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
      {!onchain && (
        <View style={{ width: 16, height: 16, borderRadius: 8, overflow: 'hidden', marginRight: 7 }}>
          <Image source={require('../../assets/logos/coingecko.png')} style={{ width: 17, height: 17, marginLeft: -0.5, marginTop: -0.5 }} />
        </View>
      )}
      <Text style={{ color: '#8a8a8a', fontSize: 12, textDecorationLine: 'underline' }}>
        {onchain ? 'On-chain data provided by GeckoTerminal' : 'Data provided by CoinGecko'}
      </Text>
    </TouchableOpacity>
  );
}
