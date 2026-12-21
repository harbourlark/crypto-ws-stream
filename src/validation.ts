import { SUPPORTED_EXCHANGES, isExchangeId, type ExchangeId } from './types.js';

const SYMBOL_RE = /^[A-Z0-9]{1,16}$/;

export function normalizeBaseSymbol(raw: string | undefined): string {
  const symbol = (raw ?? 'BTC').trim().toUpperCase();
  if (!SYMBOL_RE.test(symbol)) {
    throw new Error(
      `Invalid base symbol "${raw ?? ''}". Expected 1 to 16 alphanumeric characters (for example BTC, ETH, SOL).`,
    );
  }
  return symbol;
}

export function normalizeExchanges(raw?: readonly string[]): ExchangeId[] {
  if (!raw || raw.length === 0) {
    return [...SUPPORTED_EXCHANGES];
  }
  const unique: ExchangeId[] = [];
  const seen = new Set<ExchangeId>();
  for (const item of raw) {
    const id = item.trim().toLowerCase();
    if (!isExchangeId(id)) {
      throw new Error(
        `Unsupported exchange "${item}". Supported: ${SUPPORTED_EXCHANGES.join(', ')}`,
      );
    }
    if (!seen.has(id)) {
      seen.add(id);
      unique.push(id);
    }
  }
  return unique;
}
