# ChatFi Markets

CoinGecko-powered features for the ChatFi mobile app (React Native / Expo, Solana).

## Portfolio profit and loss

`pnl.ts` and `PnlScreen.tsx`. Cost basis comes from the wallet's own swap history, valued in USD
through USDC and USDT, or through SOL priced by CoinGecko at the time of each swap. Realized PnL
comes from tokens sold; unrealized PnL from what is still held at today's price. Anything that
cannot be priced honestly (tokens received by transfer, swaps between two unpriced tokens) is
reported as not covered instead of guessed.

## Price alerts

`AlertsScreen.tsx`. Set a target price for any token you hold. A scheduled job (the workflow in
`.github/workflows/price-alerts.yml`, every 5 minutes) asks ChatFi's server to check CoinGecko prices and
send a push notification when a target is crossed.

## Chart pins

`pins.ts`. Marks the standout candles on a token chart (biggest moves, volume spikes). Tap a pin to open a
card with the move, the volume and a link to the pool. Large-trade and news pins from CoinGecko come next.
