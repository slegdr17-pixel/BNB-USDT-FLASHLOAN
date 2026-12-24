# BNB USDT Flash-Loan Lab

Educational local-only Hardhat project using mock ERC-20 tokens, a mock lender, and deterministic mock swap routers. It does not connect to BNB Chain, Venus, DODO, PancakeSwap, or live liquidity.

## Run
```bash
npm install
npx hardhat compile
npx hardhat test
```
Requires Node.js 20+. No wallet, RPC URL, private key, or real funds are needed.

This is a learning scaffold, not audited or production-ready. Do not deploy to mainnet. Live protocol adapters require separate implementation and security review.
