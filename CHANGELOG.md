# Changelog

## 0.2.0 (2026-12-22)

- Added zero-network `crypto-ws-stream/analytics` subpath export (`summariseLiveSpreads`, `computeTickThroughput`, `detectStaleVenues`, and `LiveQuoteBook`), also re-exported from the root entry point.
- Added `--summary` CLI flag to print a consolidated cross-exchange BBO and dispersion summary on clean exit (written to `stderr` in `ndjson` mode so `stdout` stays valid NDJSON).
- Added deterministic `node:test` unit test suite (`test/analytics.test.mjs`) wired into `npm test`, `prepublishOnly`, and Node 20/22 CI.
- Extended `npm run smoke` to exercise `LiveQuoteBook` spread, throughput, and freshness checks against live mainnet ticks.

## 0.1.1 (2026-12-21)

- Added `AbortSignal` support to `streamCryptoTicks`.
- Added `createCryptoTickIterator` async generator for `for await` consumption with bounded buffering.
- Added strict symbol and exchange validation helpers (`normalizeBaseSymbol`, `normalizeExchanges`).
- Hardened CLI argument parsing (rejects unknown flags and missing values with exit code `2`), added `-v` / `--version`, and added a `realpathSync` entrypoint guard.
- Added live mainnet smoke check (`npm run smoke`) plus `SECURITY.md`, `CONTRIBUTING.md`, and expanded documentation covering all 10 active Siebly SDKs.

## 0.1.0 (2026-12-20)

- Initial release with unified WebSocket ticker and BBO streaming across 10 exchanges.
