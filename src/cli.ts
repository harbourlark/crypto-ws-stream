#!/usr/bin/env node
import { readFileSync, realpathSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  LiveQuoteBook,
  SUPPORTED_EXCHANGES,
  normalizeBaseSymbol,
  normalizeExchanges,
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
  summary: boolean;
  help: boolean;
  version: boolean;
}

function readPackageVersion(): string {
  try {
    const pkgPath = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'package.json');
    const parsed = JSON.parse(readFileSync(pkgPath, 'utf8')) as { version?: string };
    return parsed.version ?? '0.0.0';
  } catch {
    return '0.0.0';
  }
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
  --summary              Print cross-exchange BBO and dispersion summary on exit
  -v, --version          Show version number
  -h, --help             Show this help message

Examples:
  crypto-ws-stream --symbol BTC --limit 20 --summary
  crypto-ws-stream --symbol ETH --exchanges hyperliquid,binance,okx --format ndjson
  crypto-ws-stream --symbol SOL --duration 10 --summary
`);
}

function requireValue(argv: string[], index: number, flag: string): string {
  const value = argv[index + 1];
  if (value === undefined || value.startsWith('-')) {
    throw new Error(`Missing value for ${flag}.`);
  }
  return value;
}

export function parseArgs(argv: string[]): CliArgs {
  const args: CliArgs = {
    symbol: 'BTC',
    exchanges: [...SUPPORTED_EXCHANGES],
    format: 'table',
    limit: 0,
    durationSec: 0,
    summary: false,
    help: false,
    version: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === '-h' || token === '--help') {
      args.help = true;
    } else if (token === '-v' || token === '--version') {
      args.version = true;
    } else if (token === '--summary') {
      args.summary = true;
    } else if (token === '--symbol') {
      args.symbol = normalizeBaseSymbol(requireValue(argv, i, '--symbol'));
      i += 1;
    } else if (token === '--exchanges') {
      const raw = requireValue(argv, i, '--exchanges').trim().toLowerCase();
      if (raw === 'all') {
        args.exchanges = [...SUPPORTED_EXCHANGES];
      } else {
        args.exchanges = normalizeExchanges(raw.split(','));
      }
      i += 1;
    } else if (token === '--format') {
      const fmt = requireValue(argv, i, '--format').trim().toLowerCase();
      if (fmt !== 'table' && fmt !== 'ndjson') {
        throw new Error('Format must be "table" or "ndjson".');
      }
      args.format = fmt;
      i += 1;
    } else if (token === '--limit') {
      const n = Number(requireValue(argv, i, '--limit'));
      if (!Number.isInteger(n) || n < 0) {
        throw new Error('--limit must be a non-negative integer.');
      }
      args.limit = n;
      i += 1;
    } else if (token === '--duration') {
      const s = Number(requireValue(argv, i, '--duration'));
      if (!Number.isFinite(s) || s < 0) {
        throw new Error('--duration must be a non-negative number of seconds.');
      }
      args.durationSec = s;
      i += 1;
    } else {
      throw new Error(`Unknown argument "${token}". Run with --help for usage.`);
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
    process.exit(2);
  }

  if (args.help) {
    printHelp();
    process.exit(0);
  }

  if (args.version) {
    console.log(readPackageVersion());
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

  const book = args.summary ? new LiveQuoteBook() : null;
  let count = 0;
  let timer: NodeJS.Timeout | undefined;
  const controller = new AbortController();

  const shutdown = () => {
    if (timer) clearTimeout(timer);
    controller.abort();
    if (book) {
      const summary = book.summarise();
      if (args.format === 'ndjson') {
        console.error(JSON.stringify({ type: 'summary', ...summary }));
      } else {
        console.log('-'.repeat(90));
        console.log(
          `Summary: ${summary.venueCount} venue(s) | bestBid=${summary.bestBid ? `${summary.bestBid.exchange}@${formatPrice(summary.bestBid.price)}` : '-'} | bestAsk=${summary.bestAsk ? `${summary.bestAsk.exchange}@${formatPrice(summary.bestAsk.price)}` : '-'} | dispersion=${summary.dispersionBps !== undefined ? `${summary.dispersionBps.toFixed(2)} bps` : '-'}`,
        );
      }
    }
    process.exit(0);
  };

  streamCryptoTicks({
    symbol: args.symbol,
    exchanges: args.exchanges,
    signal: controller.signal,
    onTick: (tick) => {
      book?.ingest(tick);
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

const isEntrypoint = (() => {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(process.argv[1]);
  } catch {
    return false;
  }
})();

if (isEntrypoint) {
  main();
}
