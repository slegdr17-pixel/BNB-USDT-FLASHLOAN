# BNB USDT Flash-Loan Lab

Educational local-only Hardhat project using mock ERC-20 tokens, a mock lender, and deterministic mock swap routers. It does **not** connect to BNB Chain, Venus, DODO, PancakeSwap, or live liquidity.

## Run locally

```bash
npm install
npx hardhat compile
npx hardhat test
```

Node.js 20+ is recommended. No wallet, RPC URL, private key, or real funds are needed.

## Safety and scope

- The lender and swap routers are test doubles, not deployed protocols.
- The executor is a learning scaffold, not audited or production-ready.
- Do not deploy this code or send real funds to it.
- Live protocol adapters, token compatibility, oracle/price protections, MEV handling, gas-profit simulation, and independent security review are required before any real deployment.

The test suite checks repayment, net-profit accounting, pre-existing-balance isolation, approval cleanup, owner authorization, malformed routes, and callback authentication.


## Obsidian web dashboard

A separate Vite + React dashboard lives in `web/`.

```bash
cd web
npm install
npm run dev
```

To create a production frontend bundle:

```bash
npm run build
```

The dashboard currently runs in **simulation mode** with illustrative market data. It does not connect a wallet, query live prices, borrow funds, or submit transactions.

### Lending-provider bridge

The integration boundary is `web/src/bridge/provider.js`. It is intentionally unconfigured so the project owner can select a lending provider later. Once selected, its adapter must be implemented against the provider's verified BNB Chain contracts, callback rules, fee model, and repayment requirements. Keep signing and private keys out of frontend code. A real execution path must also be secured and independently reviewed before handling funds.
