# ChatFi Markets

CoinGecko-powered features for the ChatFi mobile app (React Native / Expo, Solana).

## Portfolio profit and loss

`pnl.ts` and `PnlScreen.tsx`. Cost basis comes from the wallet's own swap history, valued in USD
through USDC and USDT, or through SOL priced by CoinGecko at the time of each swap. Realized PnL
comes from tokens sold; unrealized PnL from what is still held at today's price. Anything that
cannot be priced honestly (tokens received by transfer, swaps between two unpriced tokens) is
reported as not covered instead of guessed.

More coming: chart pins from CoinGecko onchain trades and news, and price alerts.
