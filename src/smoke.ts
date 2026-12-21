import {
  SUPPORTED_EXCHANGES,
  createCryptoTickIterator,
  normalizeBaseSymbol,
  normalizeExchanges,
  streamCryptoTicks,
  type ExchangeId,
  type NormalizedTick,
} from './index.js';

function assert(condition: unknown, message: string): void {
  if (!condition) {
    throw new Error(`Smoke check failed: ${message}`);
  }
}

async function runSmoke(): Promise<void> {
  // 1. Validate symbol and exchange guards
  assert(normalizeBaseSymbol('btc') === 'BTC', 'normalizeBaseSymbol uppercases valid symbol');
  assert(SUPPORTED_EXCHANGES.length === 10, 'all 10 active exchanges are registered');
  assert(
    normalizeExchanges(['hyperliquid', 'hyperliquid', 'binance']).length === 2,
    'normalizeExchanges deduplicates exchanges',
  );

  let badSymbolThrew = false;
  try {
    normalizeBaseSymbol('BTC/USD!');
  } catch {
    badSymbolThrew = true;
  }
  assert(badSymbolThrew, 'invalid symbol throws');

  // 2. Live mainnet WebSocket callback check across Hyperliquid, OKX, and Kraken (zero API keys)
  const targetExchanges: ExchangeId[] = ['hyperliquid', 'okx', 'kraken'];
  const seen = new Map<ExchangeId, NormalizedTick>();
  const controller = new AbortController();

  await new Promise<void>((resolve, reject) => {
    const timeout = setTimeout(() => {
      controller.abort();
      if (seen.size >= 2) {
        resolve();
      } else {
        reject(
          new Error(
            `Timed out waiting for live ticks. Received from: ${[...seen.keys()].join(', ') || 'none'}`,
          ),
        );
      }
    }, 15_000);

    streamCryptoTicks({
      symbol: 'BTC',
      exchanges: targetExchanges,
      signal: controller.signal,
      onTick: (tick) => {
        if (!Number.isFinite(tick.mid) || tick.mid <= 0) return;
        seen.set(tick.exchange, tick);
        if (seen.size === targetExchanges.length) {
          clearTimeout(timeout);
          controller.abort();
          resolve();
        }
      },
      onError: () => {
        // Ignore transient regional network errors during live smoke
      },
    });
  });

  assert(seen.has('hyperliquid'), 'received live Hyperliquid BTC tick');
  for (const [exchange, tick] of seen.entries()) {
    console.log(
      `PASS callback [${exchange}] ${tick.symbol} mid=${tick.mid.toFixed(2)} spreadBps=${tick.spreadBps?.toFixed(2) ?? 'n/a'}`,
    );
  }

  // 3. Live AsyncGenerator + AbortSignal check on Hyperliquid ETH
  const iterController = new AbortController();
  const iterTimeout = setTimeout(() => iterController.abort(), 10_000);
  let iterTick: NormalizedTick | undefined;

  for await (const tick of createCryptoTickIterator({
    symbol: 'ETH',
    exchanges: ['hyperliquid'],
    signal: iterController.signal,
  })) {
    iterTick = tick;
    iterController.abort();
    break;
  }
  clearTimeout(iterTimeout);

  assert(iterTick && iterTick.mid > 0, 'createCryptoTickIterator yielded live Hyperliquid ETH tick');
  console.log(`PASS iterator [hyperliquid] ${iterTick!.symbol} mid=${iterTick!.mid.toFixed(2)}`);
  console.log('ALL SMOKE CHECKS PASSED');
  process.exit(0);
}

runSmoke().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
