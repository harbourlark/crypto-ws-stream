import { connectExchangeStream, formatExchangeSymbol } from './exchanges.js';
import {
  SUPPORTED_EXCHANGES,
  isExchangeId,
  type ExchangeId,
  type NormalizedTick,
  type StreamHandle,
  type StreamOptions,
} from './types.js';

export {
  SUPPORTED_EXCHANGES,
  isExchangeId,
  formatExchangeSymbol,
  type ExchangeId,
  type NormalizedTick,
  type StreamHandle,
  type StreamOptions,
};

export function streamCryptoTicks(options: StreamOptions): StreamHandle {
  const baseAsset = (options.symbol ?? 'BTC').trim().toUpperCase();
  const exchanges: ExchangeId[] =
    options.exchanges && options.exchanges.length > 0
      ? [...new Set(options.exchanges)]
      : [...SUPPORTED_EXCHANGES];

  const closers = exchanges.map((exchange) =>
    connectExchangeStream(exchange, baseAsset, options.onTick, options.onError),
  );

  let closed = false;
  return {
    exchanges,
    close: () => {
      if (closed) return;
      closed = true;
      for (const close of closers) {
        try {
          close();
        } catch {
          // Ignore close errors during shutdown
        }
      }
    },
  };
}
