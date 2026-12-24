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
