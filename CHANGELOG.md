# Changelog

## 0.1.1 (2026-12-21)

- Added `AbortSignal` support to `streamCryptoTicks`.
- Added `createCryptoTickIterator` async generator for `for await` consumption with bounded buffering.
- Added strict symbol and exchange validation helpers (`normalizeBaseSymbol`, `normalizeExchanges`).
- Hardened CLI argument parsing (rejects unknown flags and missing values with exit code `2`), added `-v` / `--version`, and added a `realpathSync` entrypoint guard.
- Added live mainnet smoke check (`npm run smoke`) plus `SECURITY.md`, `CONTRIBUTING.md`, and expanded documentation covering all 10 active Siebly SDKs.

## 0.1.0 (2026-12-20)

- Initial release with unified WebSocket ticker and BBO streaming across 10 exchanges.
