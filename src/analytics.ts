import type { ExchangeId, NormalizedTick } from './types.js';

export interface VenueQuoteStatus {
  exchange: ExchangeId;
  symbol: string;
  bid?: number;
  ask?: number;
  mid: number;
  spreadBps?: number;
  timestamp: number;
  ageMs: number;
}

export interface LiveSpreadOptions {
  /** Exclude ticks older than this age relative to nowMs. Omit or set <= 0 to keep all ticks. */
  staleAfterMs?: number;
  /** Reference timestamp in milliseconds. Defaults to the newest tick timestamp (or Date.now() when empty). */
  nowMs?: number;
}

export interface LiveSpreadSummary {
  venueCount: number;
  excludedStaleCount: number;
  referenceTimestamp: number;
  bestBid?: { exchange: ExchangeId; price: number };
  bestAsk?: { exchange: ExchangeId; price: number };
  /** Positive when bestBid > bestAsk (crossed market), negative for normal consolidated spread. */
  crossedSpreadBps?: number;
  minMid?: { exchange: ExchangeId; price: number };
  maxMid?: { exchange: ExchangeId; price: number };
  medianMid?: number;
  /** Relative difference between maxMid and minMid in basis points. */
  dispersionBps?: number;
  tightestVenue?: { exchange: ExchangeId; spreadBps: number };
  venues: VenueQuoteStatus[];
}

export interface ExchangeThroughput {
  exchange: ExchangeId;
  tickCount: number;
  ticksPerSecond: number;
  avgIntervalMs: number | null;
}

export interface TickThroughputSummary {
  totalTicks: number;
  windowMs: number;
  totalTicksPerSecond: number;
  byExchange: ExchangeThroughput[];
}

export interface StaleVenueOptions {
  /** Exchanges expected to be streaming. Defaults to the exchanges present in the input. */
  expectedExchanges?: readonly ExchangeId[];
  /** Maximum acceptable tick age in milliseconds. Must be > 0. */
  staleAfterMs: number;
  /** Reference timestamp in milliseconds. Defaults to Date.now(). */
  nowMs?: number;
}

export interface StaleVenueEntry {
  exchange: ExchangeId;
  status: 'missing' | 'stale';
  lastTimestamp?: number;
  ageMs?: number;
}

export interface StaleVenueReport {
  nowMs: number;
  staleAfterMs: number;
  healthyExchanges: ExchangeId[];
  staleOrMissing: StaleVenueEntry[];
  allHealthy: boolean;
}

export interface LiveQuoteBookOptions {
  /** Maximum historical ticks retained per exchange for throughput calculations. Defaults to 200. */
  maxHistoryPerExchange?: number;
}

function roundTo(value: number, decimals = 4): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

function computeMedian(values: readonly number[]): number | undefined {
  if (values.length === 0) return undefined;
  const sorted = [...values].sort((a, b) => a - b);
  const midIdx = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) {
    return sorted[midIdx];
  }
  return (sorted[midIdx - 1] + sorted[midIdx]) / 2;
}

function latestTicksByExchange(ticks: readonly NormalizedTick[]): Map<ExchangeId, NormalizedTick> {
  const latest = new Map<ExchangeId, NormalizedTick>();
  for (const tick of ticks) {
    if (!Number.isFinite(tick.mid) || tick.mid <= 0) continue;
    const prev = latest.get(tick.exchange);
    if (!prev || tick.timestamp >= prev.timestamp) {
      latest.set(tick.exchange, tick);
    }
  }
  return latest;
}

export function summariseLiveSpreads(
  ticks: readonly NormalizedTick[],
  options: LiveSpreadOptions = {},
): LiveSpreadSummary {
  const latestMap = latestTicksByExchange(ticks);
  let maxTs = 0;
  for (const tick of latestMap.values()) {
    if (tick.timestamp > maxTs) maxTs = tick.timestamp;
  }
  const referenceTimestamp = options.nowMs ?? (maxTs > 0 ? maxTs : Date.now());
  const staleAfterMs = options.staleAfterMs ?? 0;

  const venues: VenueQuoteStatus[] = [];
  let excludedStaleCount = 0;

  for (const tick of latestMap.values()) {
    const ageMs = Math.max(0, referenceTimestamp - tick.timestamp);
    if (staleAfterMs > 0 && ageMs > staleAfterMs) {
      excludedStaleCount += 1;
      continue;
    }
    venues.push({
      exchange: tick.exchange,
      symbol: tick.symbol,
      bid: tick.bid,
      ask: tick.ask,
      mid: tick.mid,
      spreadBps: tick.spreadBps,
      timestamp: tick.timestamp,
      ageMs,
    });
  }

  venues.sort((a, b) => a.exchange.localeCompare(b.exchange));

  if (venues.length === 0) {
    return {
      venueCount: 0,
      excludedStaleCount,
      referenceTimestamp,
      venues: [],
    };
  }

  let bestBid: { exchange: ExchangeId; price: number } | undefined;
  let bestAsk: { exchange: ExchangeId; price: number } | undefined;
  let minMid: { exchange: ExchangeId; price: number } | undefined;
  let maxMid: { exchange: ExchangeId; price: number } | undefined;
  let tightestVenue: { exchange: ExchangeId; spreadBps: number } | undefined;

  for (const v of venues) {
    if (v.bid !== undefined && Number.isFinite(v.bid) && v.bid > 0) {
      if (!bestBid || v.bid > bestBid.price) {
        bestBid = { exchange: v.exchange, price: v.bid };
      }
    }
    if (v.ask !== undefined && Number.isFinite(v.ask) && v.ask > 0) {
      if (!bestAsk || v.ask < bestAsk.price) {
        bestAsk = { exchange: v.exchange, price: v.ask };
      }
    }
    if (!minMid || v.mid < minMid.price) {
      minMid = { exchange: v.exchange, price: v.mid };
    }
    if (!maxMid || v.mid > maxMid.price) {
      maxMid = { exchange: v.exchange, price: v.mid };
    }
    if (v.spreadBps !== undefined && Number.isFinite(v.spreadBps)) {
      if (!tightestVenue || v.spreadBps < tightestVenue.spreadBps) {
        tightestVenue = { exchange: v.exchange, spreadBps: roundTo(v.spreadBps, 4) };
      }
    }
  }

  const medianMid = computeMedian(venues.map((v) => v.mid));
  const dispersionBps =
    minMid && maxMid && minMid.price > 0
      ? roundTo(((maxMid.price - minMid.price) / minMid.price) * 10_000, 4)
      : undefined;

  let crossedSpreadBps: number | undefined;
  if (bestBid && bestAsk) {
    const midRef = (bestBid.price + bestAsk.price) / 2;
    if (midRef > 0) {
      crossedSpreadBps = roundTo(((bestBid.price - bestAsk.price) / midRef) * 10_000, 4);
    }
  }

  return {
    venueCount: venues.length,
    excludedStaleCount,
    referenceTimestamp,
    bestBid,
    bestAsk,
    crossedSpreadBps,
    minMid,
    maxMid,
    medianMid: medianMid !== undefined ? roundTo(medianMid, 8) : undefined,
    dispersionBps,
    tightestVenue,
    venues,
  };
}

export function computeTickThroughput(
  ticks: readonly NormalizedTick[],
  windowMs?: number,
): TickThroughputSummary {
  if (ticks.length === 0) {
    return {
      totalTicks: 0,
      windowMs: windowMs && windowMs > 0 ? windowMs : 0,
      totalTicksPerSecond: 0,
      byExchange: [],
    };
  }

  let minTs = Number.POSITIVE_INFINITY;
  let maxTs = Number.NEGATIVE_INFINITY;
  const grouped = new Map<ExchangeId, number[]>();

  for (const tick of ticks) {
    if (tick.timestamp < minTs) minTs = tick.timestamp;
    if (tick.timestamp > maxTs) maxTs = tick.timestamp;
    const list = grouped.get(tick.exchange);
    if (list) {
      list.push(tick.timestamp);
    } else {
      grouped.set(tick.exchange, [tick.timestamp]);
    }
  }

  const observedSpanMs = Math.max(1, maxTs - minTs);
  const effectiveWindowMs = windowMs !== undefined && windowMs > 0 ? windowMs : observedSpanMs;
  const windowSec = effectiveWindowMs / 1000;

  const byExchange: ExchangeThroughput[] = [];
  for (const [exchange, timestamps] of grouped.entries()) {
    timestamps.sort((a, b) => a - b);
    let avgIntervalMs: number | null = null;
    if (timestamps.length >= 2) {
      const span = timestamps[timestamps.length - 1] - timestamps[0];
      avgIntervalMs = roundTo(span / (timestamps.length - 1), 2);
    }
    byExchange.push({
      exchange,
      tickCount: timestamps.length,
      ticksPerSecond: roundTo(timestamps.length / windowSec, 3),
      avgIntervalMs,
    });
  }

  byExchange.sort((a, b) => b.tickCount - a.tickCount || a.exchange.localeCompare(b.exchange));

  return {
    totalTicks: ticks.length,
    windowMs: effectiveWindowMs,
    totalTicksPerSecond: roundTo(ticks.length / windowSec, 3),
    byExchange,
  };
}

export function detectStaleVenues(
  input: ReadonlyMap<ExchangeId, NormalizedTick> | readonly NormalizedTick[],
  options: StaleVenueOptions,
): StaleVenueReport {
  if (!Number.isFinite(options.staleAfterMs) || options.staleAfterMs <= 0) {
    throw new Error('staleAfterMs must be a positive finite number.');
  }
  const nowMs = options.nowMs ?? Date.now();
  const latestMap =
    input instanceof Map ? input : latestTicksByExchange(input as readonly NormalizedTick[]);

  const expected = options.expectedExchanges
    ? [...new Set(options.expectedExchanges)]
    : [...latestMap.keys()];

  const healthyExchanges: ExchangeId[] = [];
  const staleOrMissing: StaleVenueEntry[] = [];

  for (const exchange of expected) {
    const tick = latestMap.get(exchange);
    if (!tick) {
      staleOrMissing.push({ exchange, status: 'missing' });
      continue;
    }
    const ageMs = Math.max(0, nowMs - tick.timestamp);
    if (ageMs > options.staleAfterMs) {
      staleOrMissing.push({
        exchange,
        status: 'stale',
        lastTimestamp: tick.timestamp,
        ageMs,
      });
    } else {
      healthyExchanges.push(exchange);
    }
  }

  return {
    nowMs,
    staleAfterMs: options.staleAfterMs,
    healthyExchanges,
    staleOrMissing,
    allHealthy: staleOrMissing.length === 0,
  };
}

export class LiveQuoteBook {
  private readonly latest = new Map<ExchangeId, NormalizedTick>();
  private readonly history = new Map<ExchangeId, NormalizedTick[]>();
  private readonly maxHistoryPerExchange: number;

  constructor(options: LiveQuoteBookOptions = {}) {
    const maxHistory = options.maxHistoryPerExchange ?? 200;
    if (!Number.isInteger(maxHistory) || maxHistory < 1) {
      throw new Error('maxHistoryPerExchange must be a positive integer.');
    }
    this.maxHistoryPerExchange = maxHistory;
  }

  ingest(tick: NormalizedTick): void {
    if (!Number.isFinite(tick.mid) || tick.mid <= 0) return;
    const prev = this.latest.get(tick.exchange);
    if (!prev || tick.timestamp >= prev.timestamp) {
      this.latest.set(tick.exchange, tick);
    }
    let list = this.history.get(tick.exchange);
    if (!list) {
      list = [];
      this.history.set(tick.exchange, list);
    }
    list.push(tick);
    if (list.length > this.maxHistoryPerExchange) {
      list.shift();
    }
  }

  getLatest(exchange: ExchangeId): NormalizedTick | undefined {
    return this.latest.get(exchange);
  }

  getAllLatest(): NormalizedTick[] {
    return [...this.latest.values()].sort((a, b) => a.exchange.localeCompare(b.exchange));
  }

  summarise(options: LiveSpreadOptions = {}): LiveSpreadSummary {
    return summariseLiveSpreads(this.getAllLatest(), options);
  }

  throughput(windowMs?: number): TickThroughputSummary {
    const allTicks: NormalizedTick[] = [];
    for (const list of this.history.values()) {
      allTicks.push(...list);
    }
    return computeTickThroughput(allTicks, windowMs);
  }

  detectStale(options: StaleVenueOptions): StaleVenueReport {
    return detectStaleVenues(this.latest, options);
  }

  clear(): void {
    this.latest.clear();
    this.history.clear();
  }
}
