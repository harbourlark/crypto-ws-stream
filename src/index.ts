import { connectExchangeStream, formatExchangeSymbol } from './exchanges.js';
import { normalizeBaseSymbol, normalizeExchanges } from './validation.js';
import {
  LiveQuoteBook,
  computeTickThroughput,
  detectStaleVenues,
  summariseLiveSpreads,
  type ExchangeThroughput,
  type LiveQuoteBookOptions,
  type LiveSpreadOptions,
  type LiveSpreadSummary,
  type StaleVenueEntry,
  type StaleVenueOptions,
  type StaleVenueReport,
  type TickThroughputSummary,
  type VenueQuoteStatus,
} from './analytics.js';
import {
  SUPPORTED_EXCHANGES,
  isExchangeId,
  type ExchangeId,
  type NormalizedTick,
  type StreamHandle,
  type StreamOptions,
  type TickIteratorOptions,
} from './types.js';

export {
  SUPPORTED_EXCHANGES,
  isExchangeId,
  formatExchangeSymbol,
  normalizeBaseSymbol,
  normalizeExchanges,
  LiveQuoteBook,
  summariseLiveSpreads,
  computeTickThroughput,
  detectStaleVenues,
  type ExchangeId,
  type NormalizedTick,
  type StreamHandle,
  type StreamOptions,
  type TickIteratorOptions,
  type VenueQuoteStatus,
  type LiveSpreadOptions,
  type LiveSpreadSummary,
  type ExchangeThroughput,
  type TickThroughputSummary,
  type StaleVenueOptions,
  type StaleVenueEntry,
  type StaleVenueReport,
  type LiveQuoteBookOptions,
};

export function streamCryptoTicks(options: StreamOptions): StreamHandle {
  if (typeof options.onTick !== 'function') {
    throw new Error('streamCryptoTicks requires an onTick callback function.');
  }

  const baseAsset = normalizeBaseSymbol(options.symbol);
  const exchanges = normalizeExchanges(options.exchanges);

  if (options.signal?.aborted) {
    return {
      exchanges,
      close: () => {},
    };
  }

  let closed = false;
  const closers: Array<() => void> = [];

  const close = () => {
    if (closed) return;
    closed = true;
    options.signal?.removeEventListener('abort', close);
    for (const closer of closers) {
      try {
        closer();
      } catch {
        // Ignore close errors during shutdown
      }
    }
  };

  for (const exchange of exchanges) {
    closers.push(
      connectExchangeStream(
        exchange,
        baseAsset,
        (tick) => {
          if (!closed) {
            options.onTick(tick);
          }
        },
        options.onError,
      ),
    );
  }

  options.signal?.addEventListener('abort', close, { once: true });

  return {
    exchanges,
    close,
  };
}

export async function* createCryptoTickIterator(
  options: TickIteratorOptions = {},
): AsyncGenerator<NormalizedTick, void, void> {
  const maxBufferSize = options.maxBufferSize ?? 1000;
  if (!Number.isInteger(maxBufferSize) || maxBufferSize < 1) {
    throw new Error('maxBufferSize must be a positive integer.');
  }

  const queue: NormalizedTick[] = [];
  let notify: (() => void) | null = null;
  let done = false;

  const wake = () => {
    if (notify) {
      const fn = notify;
      notify = null;
      fn();
    }
  };

  const handle = streamCryptoTicks({
    symbol: options.symbol,
    exchanges: options.exchanges,
    onError: options.onError,
    signal: options.signal,
    onTick: (tick) => {
      if (done) return;
      if (queue.length >= maxBufferSize) {
        queue.shift();
      }
      queue.push(tick);
      wake();
    },
  });

  const onAbort = () => {
    done = true;
    handle.close();
    wake();
  };

  if (options.signal?.aborted) {
    onAbort();
  } else {
    options.signal?.addEventListener('abort', onAbort, { once: true });
  }

  try {
    while (true) {
      if (queue.length > 0) {
        const next = queue.shift()!;
        yield next;
        continue;
      }
      if (done) {
        break;
      }
      await new Promise<void>((resolve) => {
        notify = resolve;
      });
    }
  } finally {
    done = true;
    options.signal?.removeEventListener('abort', onAbort);
    handle.close();
  }
}
