# Security Policy

## Scope

`crypto-ws-stream` only subscribes to public market data WebSocket channels through the underlying Siebly SDKs. It does not require API keys, private keys, or wallet credentials.

If you extend this project to use private WebSocket streams or authenticated REST endpoints:

- Always restrict exchange API keys with strict IP whitelists.
- Grant only the minimum permissions required for your workload (never enable withdrawal permissions for trading or monitoring keys).
- For Hyperliquid, use a dedicated API wallet rather than your main wallet private key.

## Reporting a vulnerability

Please open a private security advisory on GitHub or report the issue via [https://github.com/harbourlark/crypto-ws-stream/security](https://github.com/harbourlark/crypto-ws-stream/security).
