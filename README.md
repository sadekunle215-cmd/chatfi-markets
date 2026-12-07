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
card with the move, the volume and a link to the pool. Large-trade and news pins from CoinGecko mark the biggest moves on the chart (`pins.ts`, served by ChatFi's `/api/app/chart-events` route).

## Token check

`TokenCheckScreen.tsx` and `tokenCheck.ts`. Scan a token QR code or paste an address and get a plain-language
safety check before you buy: liquidity, pool age, mint and freeze authority, holder concentration and recent
selling, plus an overall verdict. Each check is labeled Good, Caution or Risk, and anything the data does not
cover is shown as Unknown instead of guessed.

### How CoinGecko API is used

The app calls ChatFi's own `/api/token-check` route. The server asks CoinGecko's onchain endpoints for the
token's info (holders), its pools (liquidity, age, buy and sell counts) and reads the mint account from Solana
for the mint and freeze authority. The CoinGecko key stays on the server and is never in the APK. Market data
by CoinGecko is credited on the result screen.

CoinGecko is used in three more places:

- **Profit and loss** (`pnl.ts`): the wallet's swap history comes from Helius. CoinGecko supplies the SOL price at the time of each swap and today's price, so profit is valued in dollars. The app asks only for public price data, so no key is in the APK.
- **Price alerts:** a scheduled job asks ChatFi's server to check CoinGecko prices every five minutes.
- **Chart pins:** ChatFi's `/api/app/chart-events` route asks CoinGecko for the largest onchain trades and the latest news for a token and marks them on the chart.


## Wallet connect (Mobile Wallet Adapter)

The Analyze wallet chip opens a Mobile Wallet Adapter session as a dApp: the user picks Seeker, Phantom or Solflare, the wallet authorizes and signs a short message that ChatFi verifies against the wallet's public key, and ChatFi shows profit and loss for that address using CoinGecko pricing. ChatFi never receives keys.

## Attribution

Data is credited as "Data provided by CoinGecko" (linked to coingecko.com/en/api) and on-chain data as "On-chain data provided by GeckoTerminal", following the CoinGecko attribution guide.
