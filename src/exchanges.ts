import {
  WebsocketClient as HyperliquidWsClient,
  type DefaultLogger as HyperliquidLogger,
} from '@siebly/hyperliquid-api';
import {
  WebsocketClient as BinanceWsClient,
  WS_KEY_MAP as BINANCE_WS_KEY_MAP,
} from 'binance';
import { WebsocketClient as BybitWsClient } from 'bybit-api';
import { WebsocketClient as OkxWsClient } from 'okx-api';
import { WebsocketClientV2 as BitgetWsClient } from 'bitget-api';
import {
  WebsocketClient as KucoinWsClient,
  WS_KEY_MAP as KUCOIN_WS_KEY_MAP,
} from 'kucoin-api';
import {
  WebsocketClient as GateWsClient,
  WS_KEY_MAP as GATE_WS_KEY_MAP,
} from 'gateio-api';
import {
  WebsocketClient as CoinbaseWsClient,
  WS_KEY_MAP as COINBASE_WS_KEY_MAP,
} from 'coinbase-api';
import {
  WebsocketClient as KrakenWsClient,
  WS_KEY_MAP as KRAKEN_WS_KEY_MAP,
} from '@siebly/kraken-api';
import {
  WebsocketClient as HtxWsClient,
  WS_KEY_MAP as HTX_WS_KEY_MAP,
} from '@siebly/htx-api';
import type { ExchangeId, NormalizedTick } from './types.js';

const silentLogger = {
  trace: () => {},
  info: () => {},
  error: () => {},
  debug: () => {},
  warn: () => {},
  silly: () => {},
};

const hlSilentLogger: HyperliquidLogger = {
  trace: () => {},
  info: () => {},
  error: () => {},
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function toNumber(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim().length > 0) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return undefined;
}

function buildTick(
  exchange: ExchangeId,
  symbol: string,
  bid: number | undefined,
  ask: number | undefined,
  last: number | undefined,
  timestamp = Date.now(),
): NormalizedTick | null {
  const rawMid =
    bid !== undefined && ask !== undefined && bid > 0 && ask > 0
      ? (bid + ask) / 2
      : last;
  const mid = rawMid !== undefined ? Number(rawMid.toPrecision(12)) : undefined;
  if (mid === undefined || !Number.isFinite(mid) || mid <= 0) {
    return null;
  }
  const spreadBps =
    bid !== undefined && ask !== undefined && bid > 0 && ask > 0
      ? Number((((ask - bid) / mid) * 10_000).toFixed(2))
      : undefined;
  return {
    exchange,
    symbol,
    ...(bid !== undefined ? { bid } : {}),
    ...(ask !== undefined ? { ask } : {}),
    ...(last !== undefined ? { last } : {}),
    mid,
    ...(spreadBps !== undefined ? { spreadBps } : {}),
    timestamp,
  };
}

export function formatExchangeSymbol(exchange: ExchangeId, baseAsset: string): string {
  const base = baseAsset.trim().toUpperCase();
  switch (exchange) {
    case 'hyperliquid':
      return base;
    case 'binance':
    case 'bybit':
    case 'bitget':
      return `${base}USDT`;
    case 'okx':
    case 'kucoin':
      return `${base}-USDT`;
    case 'gateio':
      return `${base}_USDT`;
    case 'coinbase':
      return `${base}-USD`;
    case 'kraken':
      return `${base}/USD`;
    case 'htx':
      return `${base.toLowerCase()}usdt`;
  }
}

export function connectExchangeStream(
  exchange: ExchangeId,
  baseAsset: string,
  onTick: (tick: NormalizedTick) => void,
  onError?: (exchange: ExchangeId, error: unknown) => void,
): () => void {
  const symbol = formatExchangeSymbol(exchange, baseAsset);
  const reportError = (err: unknown) => {
    if (onError) onError(exchange, err);
  };

  switch (exchange) {
    case 'hyperliquid': {
      const ws = new HyperliquidWsClient({}, hlSilentLogger);
      ws.on('message', (event: unknown) => {
        if (!isRecord(event) || event.channel !== 'bbo' || !isRecord(event.data)) return;
        const bbo = event.data.bbo;
        if (!Array.isArray(bbo) || bbo.length < 2) return;
        const bidLevel = isRecord(bbo[0]) ? bbo[0] : null;
        const askLevel = isRecord(bbo[1]) ? bbo[1] : null;
        const bid = bidLevel ? toNumber(bidLevel.px) : undefined;
        const ask = askLevel ? toNumber(askLevel.px) : undefined;
        const ts = toNumber(event.data.time) ?? Date.now();
        const tick = buildTick('hyperliquid', symbol, bid, ask, undefined, ts);
        if (tick) onTick(tick);
      });
      ws.on('exception', reportError);
      void ws.subscribe({ type: 'bbo', coin: symbol });
      return () => {
        ws.close();
      };
    }

    case 'binance': {
      const ws = new BinanceWsClient({ beautify: true }, silentLogger);
      ws.on('formattedMessage', (event: unknown) => {
        if (!isRecord(event)) return;
        const bid = toNumber(event.bidPrice);
        const ask = toNumber(event.askPrice);
        const tick = buildTick('binance', symbol, bid, ask, undefined, Date.now());
        if (tick) onTick(tick);
      });
      ws.on('exception', reportError);
      void ws.subscribe(`${symbol.toLowerCase()}@bookTicker`, BINANCE_WS_KEY_MAP.main3);
      return () => {
        ws.closeAll();
      };
    }

    case 'bybit': {
      const ws = new BybitWsClient({}, silentLogger);
      ws.on('update', (event: unknown) => {
        if (!isRecord(event) || !isRecord(event.data)) return;
        const d = event.data;
        const bid = toNumber(d.bid1Price);
        const ask = toNumber(d.ask1Price);
        const last = toNumber(d.lastPrice);
        const ts = toNumber(event.ts) ?? Date.now();
        const tick = buildTick('bybit', symbol, bid, ask, last, ts);
        if (tick) onTick(tick);
      });
      ws.on('exception', reportError);
      void ws.subscribeV5(`tickers.${symbol}`, 'linear');
      return () => {
        ws.closeAll();
      };
    }

    case 'okx': {
      const ws = new OkxWsClient({}, silentLogger);
      ws.on('update', (event: unknown) => {
        if (!isRecord(event) || !Array.isArray(event.data) || event.data.length === 0) return;
        const first = event.data[0];
        if (!isRecord(first)) return;
        const bid = toNumber(first.bidPx);
        const ask = toNumber(first.askPx);
        const last = toNumber(first.last);
        const ts = toNumber(first.ts) ?? Date.now();
        const tick = buildTick('okx', symbol, bid, ask, last, ts);
        if (tick) onTick(tick);
      });
      ws.on('exception', reportError);
      void ws.subscribe({ channel: 'tickers', instId: symbol });
      return () => {
        ws.closeAll();
      };
    }

    case 'bitget': {
      const ws = new BitgetWsClient({}, silentLogger);
      ws.on('update', (event: unknown) => {
        if (!isRecord(event) || !Array.isArray(event.data) || event.data.length === 0) return;
        const first = event.data[0];
        if (!isRecord(first)) return;
        const bid = toNumber(first.bidPr);
        const ask = toNumber(first.askPr);
        const last = toNumber(first.lastPr);
        const ts = toNumber(first.ts) ?? Date.now();
        const tick = buildTick('bitget', symbol, bid, ask, last, ts);
        if (tick) onTick(tick);
      });
      ws.on('exception', reportError);
      void ws.subscribeTopic('SPOT', 'ticker', symbol);
      return () => {
        ws.closeAll();
      };
    }

    case 'kucoin': {
      const ws = new KucoinWsClient({}, silentLogger);
      ws.on('update', (event: unknown) => {
        if (!isRecord(event) || !isRecord(event.data)) return;
        const d = event.data;
        const bid = toNumber(d.bestBid);
        const ask = toNumber(d.bestAsk);
        const last = toNumber(d.price);
        const ts = toNumber(d.time) ?? Date.now();
        const tick = buildTick('kucoin', symbol, bid, ask, last, ts);
        if (tick) onTick(tick);
      });
      ws.on('exception', reportError);
      ws.subscribe(`/market/ticker:${symbol}`, KUCOIN_WS_KEY_MAP.spotPublicV1);
      return () => {
        ws.closeAll();
      };
    }

    case 'gateio': {
      const ws = new GateWsClient({}, silentLogger);
      ws.on('update', (event: unknown) => {
        if (!isRecord(event) || !isRecord(event.result)) return;
        const r = event.result;
        const bid = toNumber(r.highest_bid);
        const ask = toNumber(r.lowest_ask);
        const last = toNumber(r.last);
        const ts = toNumber(event.time_ms) ?? Date.now();
        const tick = buildTick('gateio', symbol, bid, ask, last, ts);
        if (tick) onTick(tick);
      });
      ws.on('exception', reportError);
      ws.subscribe({ topic: 'spot.tickers', payload: [symbol] }, GATE_WS_KEY_MAP.spotV4);
      return () => {
        ws.closeAll();
      };
    }

    case 'coinbase': {
      const ws = new CoinbaseWsClient({}, silentLogger);
      ws.on('update', (event: unknown) => {
        if (!isRecord(event) || !Array.isArray(event.events)) return;
        for (const ev of event.events) {
          if (!isRecord(ev) || !Array.isArray(ev.tickers)) continue;
          for (const t of ev.tickers) {
            if (!isRecord(t)) continue;
            const bid = toNumber(t.best_bid);
            const ask = toNumber(t.best_ask);
            const last = toNumber(t.price);
            const tick = buildTick('coinbase', symbol, bid, ask, last, Date.now());
            if (tick) onTick(tick);
          }
        }
      });
      ws.on('exception', reportError);
      ws.subscribe(
        { topic: 'ticker', payload: { product_ids: [symbol] } },
        COINBASE_WS_KEY_MAP.advTradeMarketData,
      );
      return () => {
        ws.closeAll();
      };
    }

    case 'kraken': {
      const ws = new KrakenWsClient({}, silentLogger);
      ws.on('message', (event: unknown) => {
        if (!isRecord(event) || event.channel !== 'ticker' || !Array.isArray(event.data)) return;
        for (const item of event.data) {
          if (!isRecord(item)) continue;
          const bid = toNumber(item.bid);
          const ask = toNumber(item.ask);
          const last = toNumber(item.last);
          const tick = buildTick('kraken', symbol, bid, ask, last, Date.now());
          if (tick) onTick(tick);
        }
      });
      ws.on('exception', reportError);
      ws.subscribe(
        { topic: 'ticker', payload: { symbol: [symbol] } },
        KRAKEN_WS_KEY_MAP.spotPublicV2,
      );
      return () => {
        ws.closeAll();
      };
    }

    case 'htx': {
      const ws = new HtxWsClient({}, silentLogger);
      ws.on('message', (event: unknown) => {
        if (!isRecord(event) || !isRecord(event.tick)) return;
        const t = event.tick;
        const bid = toNumber(t.bid);
        const ask = toNumber(t.ask);
        const ts = toNumber(t.quoteTime) ?? toNumber(event.ts) ?? Date.now();
        const tick = buildTick('htx', symbol.toUpperCase(), bid, ask, undefined, ts);
        if (tick) onTick(tick);
      });
      ws.on('exception', reportError);
      ws.subscribe({ topic: `market.${symbol}.bbo` }, HTX_WS_KEY_MAP.spotPublic);
      return () => {
        ws.closeAll();
      };
    }
  }
}
