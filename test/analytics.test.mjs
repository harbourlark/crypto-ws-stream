import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SUPPORTED_EXCHANGES,
  formatExchangeSymbol,
  normalizeBaseSymbol,
  normalizeExchanges,
} from '../dist/index.js';
import {
  LiveQuoteBook,
  computeTickThroughput,
  detectStaleVenues,
  summariseLiveSpreads,
} from '../dist/analytics.js';
import { parseArgs } from '../dist/cli.js';

const SAMPLE_TICKS = [
  {
    exchange: 'hyperliquid',
    symbol: 'BTC',
    bid: 95005,
    ask: 95007,
    mid: 95006,
    spreadBps: ((95007 - 95005) / 95006) * 10_000,
    timestamp: 1_700_000_010_000,
  },
  {
    exchange: 'binance',
    symbol: 'BTCUSDT',
    bid: 95000,
    ask: 95001,
    mid: 95000.5,
    spreadBps: ((95001 - 95000) / 95000.5) * 10_000,
    timestamp: 1_700_000_010_500,
  },
  {
    exchange: 'okx',
    symbol: 'BTC-USDT',
    bid: 94995,
    ask: 94999,
    mid: 94997,
    spreadBps: ((94999 - 94995) / 94997) * 10_000,
    timestamp: 1_700_000_011_000,
  },
];

test('validation and symbol formatting cover all 10 active Siebly exchanges', () => {
  assert.equal(SUPPORTED_EXCHANGES.length, 10);
  assert.equal(normalizeBaseSymbol(' eth '), 'ETH');
  assert.throws(() => normalizeBaseSymbol('BTC/USDT!'), /Invalid base symbol/);
  assert.deepEqual(normalizeExchanges(['hyperliquid', 'binance', 'hyperliquid']), [
    'hyperliquid',
    'binance',
  ]);
  assert.throws(() => normalizeExchanges(['unknown']), /Unsupported exchange/);

  const formatted = new Map(SUPPORTED_EXCHANGES.map((ex) => [ex, formatExchangeSymbol(ex, 'BTC')]));
  assert.equal(formatted.get('hyperliquid'), 'BTC');
  assert.equal(formatted.get('binance'), 'BTCUSDT');
  assert.equal(formatted.get('okx'), 'BTC-USDT');
  assert.equal(formatted.get('kraken'), 'BTC/USD');
  assert.equal(formatted.get('htx'), 'btcusdt');
});

test('CLI parseArgs handles --summary, --exchanges, --format, and rejects bad flags', () => {
  const parsed = parseArgs([
    '--symbol',
    'sol',
    '--exchanges',
    'hyperliquid,okx',
    '--format',
    'ndjson',
    '--limit',
    '15',
    '--duration',
    '5',
    '--summary',
  ]);
  assert.equal(parsed.symbol, 'SOL');
  assert.deepEqual(parsed.exchanges, ['hyperliquid', 'okx']);
  assert.equal(parsed.format, 'ndjson');
  assert.equal(parsed.limit, 15);
  assert.equal(parsed.durationSec, 5);
  assert.equal(parsed.summary, true);

  assert.throws(() => parseArgs(['--bogus']), /Unknown argument/);
  assert.throws(() => parseArgs(['--format', 'csv']), /Format must be/);
  assert.throws(() => parseArgs(['--limit', '1.5']), /non-negative integer/);
  assert.throws(() => parseArgs(['--limit']), /Missing value/);
});

test('summariseLiveSpreads computes consolidated BBO, crossed spread, dispersion, and stale filtering', () => {
  const summary = summariseLiveSpreads(SAMPLE_TICKS, {
    nowMs: 1_700_000_011_000,
    staleAfterMs: 5_000,
  });
  assert.equal(summary.venueCount, 3);
  assert.equal(summary.excludedStaleCount, 0);
  assert.deepEqual(summary.bestBid, { exchange: 'hyperliquid', price: 95005 });
  assert.deepEqual(summary.bestAsk, { exchange: 'okx', price: 94999 });
  assert.ok(summary.crossedSpreadBps > 0, 'bestBid > bestAsk yields positive crossedSpreadBps');
  assert.equal(summary.tightestVenue.exchange, 'binance');
  assert.equal(summary.medianMid, 95000.5);
  assert.ok(summary.dispersionBps > 0);

  const strict = summariseLiveSpreads(SAMPLE_TICKS, {
    nowMs: 1_700_000_011_000,
    staleAfterMs: 600,
  });
  assert.equal(strict.venueCount, 2);
  assert.equal(strict.excludedStaleCount, 1);
});

test('computeTickThroughput calculates per-exchange rates and average inter-tick intervals', () => {
  const ticks = [
    { exchange: 'hyperliquid', symbol: 'BTC', mid: 95000, timestamp: 1_000 },
    { exchange: 'hyperliquid', symbol: 'BTC', mid: 95001, timestamp: 1_500 },
    { exchange: 'hyperliquid', symbol: 'BTC', mid: 95002, timestamp: 2_000 },
    { exchange: 'binance', symbol: 'BTCUSDT', mid: 95000, timestamp: 1_000 },
  ];
  const tp = computeTickThroughput(ticks, 2_000);
  assert.equal(tp.totalTicks, 4);
  assert.equal(tp.windowMs, 2_000);
  assert.equal(tp.totalTicksPerSecond, 2);
  assert.equal(tp.byExchange[0].exchange, 'hyperliquid');
  assert.equal(tp.byExchange[0].avgIntervalMs, 500);
  assert.equal(tp.byExchange[1].avgIntervalMs, null);
});

test('detectStaleVenues flags missing and stale exchanges deterministically', () => {
  const report = detectStaleVenues(SAMPLE_TICKS, {
    expectedExchanges: ['hyperliquid', 'binance', 'okx', 'kraken'],
    staleAfterMs: 600,
    nowMs: 1_700_000_011_000,
  });
  assert.equal(report.allHealthy, false);
  assert.deepEqual(report.healthyExchanges, ['binance', 'okx']);
  assert.equal(report.staleOrMissing.length, 2);
  assert.deepEqual(
    report.staleOrMissing.map((e) => [e.exchange, e.status]),
    [
      ['hyperliquid', 'stale'],
      ['kraken', 'missing'],
    ],
  );
  assert.throws(() => detectStaleVenues(SAMPLE_TICKS, { staleAfterMs: 0 }), /positive finite/);
});

test('LiveQuoteBook ingests ticks, maintains bounded history, and exposes analytics helpers', () => {
  const book = new LiveQuoteBook({ maxHistoryPerExchange: 2 });
  for (const t of SAMPLE_TICKS) {
    book.ingest(t);
  }
  book.ingest({
    exchange: 'hyperliquid',
    symbol: 'BTC',
    bid: 95010,
    ask: 95012,
    mid: 95011,
    spreadBps: ((95012 - 95010) / 95011) * 10_000,
    timestamp: 1_700_000_012_000,
  });
  book.ingest({
    exchange: 'hyperliquid',
    symbol: 'BTC',
    bid: 95012,
    ask: 95014,
    mid: 95013,
    spreadBps: ((95014 - 95012) / 95013) * 10_000,
    timestamp: 1_700_000_013_000,
  });

  assert.equal(book.getLatest('hyperliquid')?.mid, 95013);
  assert.equal(book.getAllLatest().length, 3);
  const tp = book.throughput(5_000);
  const hlTp = tp.byExchange.find((e) => e.exchange === 'hyperliquid');
  assert.equal(hlTp?.tickCount, 2, 'bounded history keeps only maxHistoryPerExchange ticks');
  assert.equal(book.summarise({ nowMs: 1_700_000_013_000 }).bestBid?.price, 95012);

  book.clear();
  assert.equal(book.getAllLatest().length, 0);
});
