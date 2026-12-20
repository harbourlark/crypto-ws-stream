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
  /** Callback invoked on every normalized WebSocket tick. */
  onTick: (tick: NormalizedTick) => void;
  /** Optional error callback for exchange WebSocket errors. */
  onError?: (exchange: ExchangeId, error: unknown) => void;
}

export interface StreamHandle {
  exchanges: ExchangeId[];
  close: () => void;
}

export function isExchangeId(value: string): value is ExchangeId {
  return (SUPPORTED_EXCHANGES as readonly string[]).includes(value);
}
