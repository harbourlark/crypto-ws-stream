# crypto-ws-stream

Zero-config TypeScript CLI and library for streaming live crypto WebSocket tickers and top-of-book (BBO) quotes across 10 major exchanges in one normalised feed.

Built on the native `WebsocketClient` implementations from [Siebly](https://siebly.io) ([siebly.com](https://siebly.com) | [docs.siebly.com](https://docs.siebly.com/)) so every connection gets automatic heartbeats, reconnection, and typed event handling with zero hardcoded WebSocket URLs and zero API keys required for public market data.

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

Run the live mainnet smoke check (zero API keys required):

```bash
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
| `-v, --version` | | Print package version |
| `-h, --help` | | Show help message |

Invalid arguments exit with code `2`.

## Library usage

### Callback API with `AbortSignal`

```ts
import { streamCryptoTicks } from 'crypto-ws-stream';

const controller = new AbortController();

const stream = streamCryptoTicks({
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
