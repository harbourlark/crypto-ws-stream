#!/usr/bin/env node
import {
  SUPPORTED_EXCHANGES,
  isExchangeId,
  streamCryptoTicks,
  type ExchangeId,
  type NormalizedTick,
} from './index.js';

interface CliArgs {
  symbol: string;
  exchanges: ExchangeId[];
  format: 'table' | 'ndjson';
  limit: number;
  durationSec: number;
  help: boolean;
}

function printHelp(): void {
  console.log(`crypto-ws-stream - Stream live crypto WebSocket tickers across 10 exchanges

Usage:
  crypto-ws-stream [options]

Options:
  --symbol <BASE>        Base asset to stream (default: BTC)
  --exchanges <LIST>     Comma-separated exchanges or "all" (default: all)
                         Supported: ${SUPPORTED_EXCHANGES.join(', ')}
  --format <FMT>         Output format: table or ndjson (default: table)
  --limit <N>            Stop after N ticks (default: 0 = unlimited)
  --duration <SECONDS>   Stop after N seconds (default: 0 = unlimited)
  -h, --help             Show this help message

Examples:
  crypto-ws-stream --symbol BTC --limit 20
  crypto-ws-stream --symbol ETH --exchanges hyperliquid,binance,okx --format ndjson
  crypto-ws-stream --symbol SOL --duration 10
`);
}

function parseArgs(argv: string[]): CliArgs {
  const args: CliArgs = {
    symbol: 'BTC',
    exchanges: [...SUPPORTED_EXCHANGES],
    format: 'table',
    limit: 0,
    durationSec: 0,
    help: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === '-h' || token === '--help') {
      args.help = true;
    } else if (token === '--symbol' && argv[i + 1]) {
      args.symbol = argv[++i].trim().toUpperCase();
    } else if (token === '--exchanges' && argv[i + 1]) {
      const raw = argv[++i].trim().toLowerCase();
      if (raw === 'all') {
        args.exchanges = [...SUPPORTED_EXCHANGES];
      } else {
        const parsed: ExchangeId[] = [];
        for (const item of raw.split(',')) {
          const id = item.trim();
          if (!isExchangeId(id)) {
            throw new Error(
              `Unsupported exchange "${id}". Supported: ${SUPPORTED_EXCHANGES.join(', ')}`,
            );
          }
          parsed.push(id);
        }
        args.exchanges = parsed;
      }
    } else if (token === '--format' && argv[i + 1]) {
      const fmt = argv[++i].trim().toLowerCase();
      if (fmt !== 'table' && fmt !== 'ndjson') {
        throw new Error('Format must be "table" or "ndjson".');
      }
      args.format = fmt;
    } else if (token === '--limit' && argv[i + 1]) {
      const n = Number(argv[++i]);
      if (!Number.isInteger(n) || n < 0) {
        throw new Error('--limit must be a non-negative integer.');
      }
      args.limit = n;
    } else if (token === '--duration' && argv[i + 1]) {
      const s = Number(argv[++i]);
      if (!Number.isFinite(s) || s < 0) {
        throw new Error('--duration must be a non-negative number of seconds.');
      }
      args.durationSec = s;
    }
  }

  return args;
}

function formatPrice(value: number | undefined): string {
  if (value === undefined) return '-';
  return value >= 100 ? value.toFixed(2) : value.toPrecision(6);
}

function formatRow(tick: NormalizedTick): string {
  const time = new Date(tick.timestamp).toISOString().slice(11, 23);
  const spread = tick.spreadBps !== undefined ? `${tick.spreadBps.toFixed(2)} bps` : '-';
  return [
    time.padEnd(12),
    tick.exchange.padEnd(12),
    tick.symbol.padEnd(10),
    formatPrice(tick.bid).padStart(12),
    formatPrice(tick.ask).padStart(12),
    formatPrice(tick.mid).padStart(12),
    spread.padStart(10),
  ].join('  ');
}

function main(): void {
  let args: CliArgs;
  try {
    args = parseArgs(process.argv.slice(2));
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  }

  if (args.help) {
    printHelp();
    process.exit(0);
  }

  if (args.format === 'table') {
    console.log(
      `Streaming ${args.symbol} across ${args.exchanges.length} exchange(s): ${args.exchanges.join(', ')}`,
    );
    console.log(
      [
        'TIME (UTC)'.padEnd(12),
        'EXCHANGE'.padEnd(12),
        'SYMBOL'.padEnd(10),
        'BID'.padStart(12),
        'ASK'.padStart(12),
        'MID'.padStart(12),
        'SPREAD'.padStart(10),
      ].join('  '),
    );
    console.log('-'.repeat(90));
  }

  let count = 0;
  let timer: NodeJS.Timeout | undefined;
  let handle: ReturnType<typeof streamCryptoTicks>;

  const shutdown = () => {
    if (timer) clearTimeout(timer);
    handle.close();
    process.exit(0);
  };

  handle = streamCryptoTicks({
    symbol: args.symbol,
    exchanges: args.exchanges,
    onTick: (tick) => {
      if (args.format === 'ndjson') {
        console.log(JSON.stringify(tick));
      } else {
        console.log(formatRow(tick));
      }
      count += 1;
      if (args.limit > 0 && count >= args.limit) {
        shutdown();
      }
    },
    onError: (exchange, error) => {
      const msg = error instanceof Error ? error.message : String(error);
      console.error(`[${exchange}] ${msg}`);
    },
  });

  if (args.durationSec > 0) {
    timer = setTimeout(shutdown, args.durationSec * 1000);
  }

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main();
