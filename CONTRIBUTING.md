# Contributing

Contributions are welcome.

## Local development

```bash
npm install
npm run typecheck
npm run build
npm run smoke
```

## Guidelines

- Keep all exchange WebSocket transport delegated to the Siebly SDKs (no hardcoded WebSocket URLs or raw `ws` connections).
- Keep all 10 supported exchanges (`hyperliquid`, `binance`, `bybit`, `okx`, `bitget`, `kucoin`, `gateio`, `coinbase`, `kraken`, `htx`) in sync.
- Run `npm run typecheck && npm run build && npm run smoke` before opening a pull request.
