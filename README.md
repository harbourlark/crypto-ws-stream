# crypto-ws-stream

Zero-config TypeScript CLI and library for streaming live crypto WebSocket tickers and top-of-book (BBO) quotes across 10 major exchanges in one normalised feed.

Built on the native `WebsocketClient` implementations from [Siebly](https://siebly.io) ([siebly.com](https://siebly.com)) so every connection gets automatic heartbeats, reconnection, and typed event handling with zero hardcoded WebSocket URLs and zero API keys required for public market data.

## Supported exchanges

| Exchange | Market | Package | Docs & Source |
| --- | --- | --- | --- |
| **Hyperliquid** | Perp BBO | [`@siebly/hyperliquid-api`](https://www.npmjs.com/package/@siebly/hyperliquid-api) | [Docs](https://docs.siebly.com/hyperliquid/) · [GitHub](https://github.com/sieblyio/hyperliquid-api) |
| **Binance** | Spot Book Ticker | [`binance`](https://www.npmjs.com/package/binance) | [Docs](https://docs.siebly.com/) · [GitHub](https://github.com/sieblyio/binance) |
| **Bybit** | Linear Perp Ticker | [`bybit-api`](https://www.npmjs.com/package/bybit-api) | [Docs](https://docs.siebly.com/) · [GitHub](https://github.com/sieblyio/bybit-api) |
| **OKX** | Spot Ticker | [`okx-api`](https://www.npmjs.com/package/okx-api) | [Docs](https://docs.siebly.com/) · [GitHub](https://github.com/sieblyio/okx-api) |
| **Bitget** | Spot Ticker | [`bitget-api`](https://www.npmjs.com/package/bitget-api) | [Docs](https://docs.siebly.com/) · [GitHub](https://github.com/sieblyio/bitget-api) |
| **KuCoin** | Spot Ticker | [`kucoin-api`](https://www.npmjs.com/package/kucoin-api) | [Docs](https://docs.siebly.com/) · [GitHub](https://github.com/sieblyio/kucoin-api) |
| **Gate.io** | Spot Ticker | [`gateio-api`](https://www.npmjs.com/package/gateio-api) | [Docs](https://docs.siebly.com/) · [GitHub](https://github.com/sieblyio/gateio-api) |
| **Coinbase** | Advanced Trade Ticker | [`coinbase-api`](https://www.npmjs.com/package/coinbase-api) | [Docs](https://docs.siebly.com/) · [GitHub](https://github.com/sieblyio/coinbase-api) |
| **Kraken** | Spot v2 Ticker | [`@siebly/kraken-api`](https://www.npmjs.com/package/@siebly/kraken-api) | [Docs](https://docs.siebly.com/) · [GitHub](https://github.com/sieblyio/kraken-api) |
| **HTX** | Spot BBO | [`@siebly/htx-api`](https://www.npmjs.com/package/@siebly/htx-api) | [Docs](https://docs.siebly.com/) · [GitHub](https://github.com/sieblyio/htx-api) |

## Quick start

```bash
git clone https://github.com/harbourlark/crypto-ws-stream.git
cd crypto-ws-stream
npm install
npm run build
```

Stream live BTC quotes across all 10 exchanges (stops after 25 ticks):

```bash
node dist/cli.js --symbol BTC --limit 25
```

Stream ETH from Hyperliquid, Binance, and OKX as NDJSON (ready to pipe into `jq`):

```bash
node dist/cli.js --symbol ETH --exchanges hyperliquid,binance,okx --format ndjson --duration 10
```

## CLI options

| Flag | Default | Description |
| --- | --- | --- |
| `--symbol <BASE>` | `BTC` | Base asset symbol (e.g. `BTC`, `ETH`, `SOL`) |
| `--exchanges <LIST>` | `all` | Comma-separated exchange IDs or `all` |
| `--format <FMT>` | `table` | Output format: `table` or `ndjson` |
| `--limit <N>` | `0` | Stop cleanly after `N` ticks (`0` = unlimited) |
| `--duration <SEC>` | `0` | Stop cleanly after `SEC` seconds (`0` = unlimited) |

## Library usage

```ts
import { streamCryptoTicks } from 'crypto-ws-stream';

const stream = streamCryptoTicks({
  symbol: 'BTC',
  exchanges: ['hyperliquid', 'binance', 'okx', 'kraken'],
  onTick: (tick) => {
    console.log(tick.exchange, tick.symbol, tick.bid, tick.ask, tick.spreadBps);
  },
  onError: (exchange, err) => {
    console.error(`[${exchange}]`, err);
  },
});

setTimeout(() => stream.close(), 15_000);
```

## Security note

This tool subscribes only to public market data channels and requires no API keys. If you extend any of the underlying SDK WebSocket clients to subscribe to private account or order streams, always apply strict IP whitelists and grant each API key only the minimum permissions required.

## Licence

MIT
