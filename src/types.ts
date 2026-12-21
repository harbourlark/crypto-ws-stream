export const SUPPORTED_EXCHANGES = [
  'hyperliquid',
  'binance',
  'bybit',
  'okx',
  'bitget',
  'kucoin',
  'gateio',
  'coinbase',
  'kraken',
  'htx',
] as const;

export type ExchangeId = (typeof SUPPORTED_EXCHANGES)[number];

export interface NormalizedTick {
  exchange: ExchangeId;
  symbol: string;
  bid?: number;
  ask?: number;
  last?: number;
  mid: number;
  spreadBps?: number;
  timestamp: number;
}

export interface StreamOptions {
  /** Base asset symbol such as BTC, ETH, or SOL. Defaults to BTC. */
  symbol?: string;
  /** Exchanges to subscribe to. Defaults to all 10 supported exchanges. */
  exchanges?: readonly ExchangeId[];
  /** Callback invoked on every normalised WebSocket tick. */
  onTick: (tick: NormalizedTick) => void;
  /** Optional error callback for exchange WebSocket errors. */
  onError?: (exchange: ExchangeId, error: unknown) => void;
  /** Optional AbortSignal to stop streaming and close all sockets cleanly. */
  signal?: AbortSignal;
}

export interface TickIteratorOptions {
  /** Base asset symbol such as BTC, ETH, or SOL. Defaults to BTC. */
  symbol?: string;
  /** Exchanges to subscribe to. Defaults to all 10 supported exchanges. */
  exchanges?: readonly ExchangeId[];
  /** Optional error callback for exchange WebSocket errors. */
  onError?: (exchange: ExchangeId, error: unknown) => void;
  /** Optional AbortSignal to end iteration and close all sockets cleanly. */
  signal?: AbortSignal;
  /** Maximum buffered ticks before dropping the oldest tick. Defaults to 1000. */
  maxBufferSize?: number;
}

export interface StreamHandle {
  exchanges: ExchangeId[];
  close: () => void;
}

export function isExchangeId(value: string): value is ExchangeId {
  return (SUPPORTED_EXCHANGES as readonly string[]).includes(value);
}
