import React from 'react';
import { View, Text, ScrollView, TouchableOpacity, BackHandler } from 'react-native';

// Wraps the wallet screen that other Solana apps open. If JavaScript fails there, the error is shown
// on screen (message and short stack) instead of the app closing, so it can be read and reported.
export default function withMwaGuard(Inner) {
  class Guard extends React.Component {
    constructor(props) {
      super(props);
      this.state = { err: null };
    }
    static getDerivedStateFromError(e) {
      return { err: e };
    }
    componentDidMount() {
      const eu = global.ErrorUtils;
      if (eu && eu.setGlobalHandler) {
        this.prev = eu.getGlobalHandler && eu.getGlobalHandler();
        eu.setGlobalHandler((e) => this.setState({ err: e }));
      }
    }
    componentWillUnmount() {
      const eu = global.ErrorUtils;
      if (eu && eu.setGlobalHandler && this.prev) eu.setGlobalHandler(this.prev);
    }
    render() {
      const e = this.state.err;
      if (e) {
        const msg = String((e && e.message) || e);
        const stack = String((e && e.stack) || '').slice(0, 900);
        return (
          <View style={{ flex: 1, backgroundColor: '#000', paddingTop: 54, paddingHorizontal: 20 }}>
            <Text style={{ color: '#fff', fontSize: 20, fontWeight: '800' }}>Wallet screen error</Text>
            <ScrollView style={{ marginTop: 14 }}>
              <Text selectable style={{ color: '#ff6b6b', fontSize: 14, lineHeight: 20 }}>{msg}</Text>
              <Text selectable style={{ color: '#9a9a9a', fontSize: 11, lineHeight: 16, marginTop: 12 }}>{stack}</Text>
            </ScrollView>
            <TouchableOpacity onPress={() => BackHandler.exitApp()} style={{ backgroundColor: '#fff', borderRadius: 14, paddingVertical: 15, alignItems: 'center', marginVertical: 20 }}>
              <Text style={{ color: '#000', fontWeight: '800' }}>Close</Text>
            </TouchableOpacity>
          </View>
        );
      }
      return <Inner {...this.props} />;
    }
  }
  return Guard;
}
