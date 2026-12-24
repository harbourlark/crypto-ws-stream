# crypto-ws-stream

[![CI](https://github.com/harbourlark/crypto-ws-stream/actions/workflows/ci.yml/badge.svg)](https://github.com/harbourlark/crypto-ws-stream/actions/workflows/ci.yml)
[![npm version](https://img.shields.io/npm/v/crypto-ws-stream.svg)](https://www.npmjs.com/package/crypto-ws-stream)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D20-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![Licence: MIT](https://img.shields.io/badge/Licence-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

Zero-config TypeScript CLI and library for streaming live crypto WebSocket tickers, top-of-book (BBO) quotes, and cross-exchange spread analytics across 10 major exchanges in one normalised feed.

Built on the native `WebsocketClient` implementations from [Siebly](https://siebly.io) ([siebly.com](https://siebly.com) | [docs.siebly.com](https://docs.siebly.com/)) so every connection gets automatic heartbeats, reconnection, and typed event handling with zero hardcoded WebSocket URLs and zero API keys required for public market data.

## Supported exchanges

| Exchange | Market | Package | Docs & Source |
| --- | --- | --- | --- |
| **Hyperliquid** | Perp BBO | [`@siebly/hyperliquid-api`](https://www.npmjs.com/package/@siebly/hyperliquid-api) | [Docs](https://docs.siebly.com/hyperliquid/) · [GitHub](https://github.com/sieblyio/hyperliquid-api) |
| **Binance** | Spot Book Ticker | [`binance`](https://www.npmjs.com/package/binance) | [Docs](https://docs.siebly.com/binance/) · [GitHub](https://github.com/sieblyio/binance) |
| **Bybit** | Linear Perp Ticker | [`bybit-api`](https://www.npmjs.com/package/bybit-api) | [Docs](https://docs.siebly.com/bybit/) · [GitHub](https://github.com/sieblyio/bybit-api) |
| **OKX** | Spot Ticker | [`okx-api`](https://www.npmjs.com/package/okx-api) | [Docs](https://docs.siebly.com/okx/) · [GitHub](https://github.com/sieblyio/okx-api) |
| **Bitget** | Spot Ticker | [`bitget-api`](https://www.npmjs.com/package/bitget-api) | [Docs](https://docs.siebly.com/bitget/) · [GitHub](https://github.com/sieblyio/bitget-api) |
| **KuCoin** | Spot Ticker | [`kucoin-api`](https://www.npmjs.com/package/kucoin-api) | [Docs](https://docs.siebly.com/kucoin/) · [GitHub](https://github.com/sieblyio/kucoin-api) |
| **Gate.io** | Spot Ticker | [`gateio-api`](https://www.npmjs.com/package/gateio-api) | [Docs](https://docs.siebly.com/gateio/) · [GitHub](https://github.com/sieblyio/gateio-api) |
| **Coinbase** | Advanced Trade Ticker | [`coinbase-api`](https://www.npmjs.com/package/coinbase-api) | [Docs](https://docs.siebly.com/coinbase/) · [GitHub](https://github.com/sieblyio/coinbase-api) |
| **Kraken** | Spot v2 Ticker | [`@siebly/kraken-api`](https://www.npmjs.com/package/@siebly/kraken-api) | [Docs](https://docs.siebly.com/kraken/) · [GitHub](https://github.com/sieblyio/kraken-api) |
| **HTX** | Spot BBO | [`@siebly/htx-api`](https://www.npmjs.com/package/@siebly/htx-api) | [Docs](https://docs.siebly.com/htx/) · [GitHub](https://github.com/sieblyio/htx-api) |

## Quick start

Install from npm:

```bash
npm install crypto-ws-stream
```

Clone and build from source:

```bash
git clone https://github.com/harbourlark/crypto-ws-stream.git
cd crypto-ws-stream
npm install
npm run build
```

Stream live BTC quotes across all 10 exchanges and print a consolidated BBO and dispersion summary after 25 ticks:

```bash
node dist/cli.js --symbol BTC --limit 25 --summary
```

Stream ETH from Hyperliquid, Binance, and OKX as NDJSON (ready to pipe into `jq`):

```bash
node dist/cli.js --symbol ETH --exchanges hyperliquid,binance,okx --format ndjson --duration 10
```

Run the deterministic unit tests and live mainnet smoke check (zero API keys required):

```bash
npm test
npm run smoke
```

## CLI options

| Flag | Default | Description |
| --- | --- | --- |
| `--symbol <BASE>` | `BTC` | Base asset symbol (1 to 16 alphanumeric characters, e.g. `BTC`, `ETH`, `SOL`) |
| `--exchanges <LIST>` | `all` | Comma-separated exchange IDs or `all` |
| `--format <FMT>` | `table` | Output format: `table` or `ndjson` |
| `--limit <N>` | `0` | Stop cleanly after `N` ticks (`0` = unlimited) |
| `--duration <SEC>` | `0` | Stop cleanly after `SEC` seconds (`0` = unlimited) |
| `--summary` | `false` | Print cross-exchange BBO and dispersion summary on exit (written to `stderr` in `ndjson` mode) |
| `-v, --version` | | Print package version |
| `-h, --help` | | Show help message |

Invalid arguments exit with code `2`.

## Library usage

### Callback API with `AbortSignal`

```ts
import { streamCryptoTicks } from 'crypto-ws-stream';

const controller = new AbortController();

streamCryptoTicks({
  symbol: 'BTC',
  exchanges: ['hyperliquid', 'binance', 'okx', 'kraken'],
  signal: controller.signal,
  onTick: (tick) => {
    console.log(tick.exchange, tick.symbol, tick.bid, tick.ask, tick.spreadBps);
  },
  onError: (exchange, err) => {
    console.error(`[${exchange}]`, err);
  },
});

setTimeout(() => controller.abort(), 15_000);
```

### Async generator (`for await`)

```ts
import { createCryptoTickIterator } from 'crypto-ws-stream';

const controller = new AbortController();
setTimeout(() => controller.abort(), 10_000);

for await (const tick of createCryptoTickIterator({
  symbol: 'ETH',
  exchanges: ['hyperliquid', 'okx', 'kraken'],
  signal: controller.signal,
})) {
  console.log(`${tick.exchange} ${tick.symbol} mid=${tick.mid}`);
}
```

### Zero-network analytics subpath (`crypto-ws-stream/analytics`)

Import pure analytics helpers directly without opening any WebSocket connections:

```ts
import {
  LiveQuoteBook,
  summariseLiveSpreads,
  computeTickThroughput,
  detectStaleVenues,
} from 'crypto-ws-stream/analytics';

const book = new LiveQuoteBook({ maxHistoryPerExchange: 500 });
// Feed ticks from streamCryptoTicks or createCryptoTickIterator:
// book.ingest(tick);

const summary = book.summarise({ staleAfterMs: 5_000 });
const throughput = book.throughput(10_000);
const health = book.detectStale({
  expectedExchanges: ['hyperliquid', 'binance', 'okx', 'kraken'],
  staleAfterMs: 5_000,
});
```

Available helpers:

- `summariseLiveSpreads(ticks, options?)`: consolidated best bid/ask, crossed spread in bps, median mid, cross-venue dispersion in bps, tightest venue, and optional stale-tick exclusion.
- `computeTickThroughput(ticks, windowMs?)`: per-exchange tick counts, ticks/sec, and average inter-tick interval in milliseconds.
- `detectStaleVenues(input, options)`: flags missing or stale exchange feeds against a configurable freshness threshold.
- `LiveQuoteBook`: stateful in-memory quote book with bounded per-exchange history for live stream aggregation.

## Normalised tick shape

```ts
interface NormalizedTick {
  exchange: ExchangeId;
  symbol: string;
  bid?: number;
  ask?: number;
  last?: number;
  mid: number;
  spreadBps?: number;
  timestamp: number;
}
```

## Security notes

Public market data WebSocket streams require no API keys or wallet secrets. If you extend this tool to subscribe to private user channels or place orders with the underlying Siebly SDKs:

- Use strict IP whitelists on every exchange API key.
- Grant only the minimum permissions needed for the required capabilities (for example, read-only keys for portfolio tracking, and no withdrawal permissions).
- On Hyperliquid, use a dedicated API wallet rather than your main wallet private key.

See [SECURITY.md](./SECURITY.md) for reporting vulnerabilities.

## Related docs

- Hyperliquid TypeScript SDK docs: [https://docs.siebly.com/hyperliquid/](https://docs.siebly.com/hyperliquid/)
- All Siebly exchange SDK docs: [https://docs.siebly.com/](https://docs.siebly.com/)
- Siebly homepage: [https://siebly.io](https://siebly.io) and [https://siebly.com](https://siebly.com)

## Licence

MIT
