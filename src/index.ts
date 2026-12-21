import { connectExchangeStream, formatExchangeSymbol } from './exchanges.js';
import { normalizeBaseSymbol, normalizeExchanges } from './validation.js';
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
  type ExchangeId,
  type NormalizedTick,
  type StreamHandle,
  type StreamOptions,
  type TickIteratorOptions,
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
  let done = Boolean(options.signal?.aborted);

  const wake = () => {
    if (notify) {
      const fn = notify;
      notify = null;
      fn();
    }
  };

  const onAbort = () => {
    done = true;
    wake();
  };

  options.signal?.addEventListener('abort', onAbort, { once: true });

  const handle = streamCryptoTicks({
    symbol: options.symbol,
    exchanges: options.exchanges,
    signal: options.signal,
    onError: options.onError,
    onTick: (tick) => {
      if (done) return;
      if (queue.length >= maxBufferSize) {
        queue.shift();
      }
      queue.push(tick);
      wake();
    },
  });

  try {
    while (!done || queue.length > 0) {
      if (queue.length > 0) {
        const next = queue.shift();
        if (next) {
          yield next;
        }
        continue;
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
