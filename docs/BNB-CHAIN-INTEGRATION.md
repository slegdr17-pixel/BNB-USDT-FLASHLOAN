# BNB Chain live data and lender integration runbook

This project is intended for real BNB Chain research and eventual execution. The current frontend reads public indexed market observations only. No borrowing or transaction execution is enabled by these feeds.

## Live data sources implemented

- **DexScreener public API** — BNB Chain token pairs for the official USDT contract. Provides pair venue, observed USD price, indexed liquidity, 24h volume, and 24h change. Refresh cadence: 30 seconds.
- **Venus public API** — `https://api.venus.io/markets?chainId=56` and `https://api.venus.io/pools?chainId=56`. Provides indexed market/pool discovery.
- **Important:** indexed price/liquidity is not an executable quote. Before any strategy can be considered, obtain router-specific quotes, read reserves/liquidity at a pinned block, estimate gas, simulate the complete transaction, account for slippage/MEV, and enforce a minimum-profit condition on-chain.

## BNB Chain identifiers

- Chain ID: `56`
- USDT (BEP-20): `0x55d398326f99059fF775485246999027B3197955`
- WBNB: `0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c`

Verify token addresses and decimals from official registries/explorers before enabling any token.

## Lender/provider directory

### Venus Core Pool — flash-loan-capable, but not permissionless

Official references:
- Flash-loan article: https://docs-v4.venus.io/technical-reference/reference-technical-articles/flashloan-core-pool
- FlashLoanFacet reference: https://docs-v4.venus.io/technical-reference/reference-core-pool/comptroller/diamond/facets/flashloan-facet
- Venus public API: https://api.venus.io
- Venus contracts/source: https://github.com/VenusProtocol/venus-protocol

Documented entry point: `executeFlashLoan(onBehalf, receiver, vTokens, underlyingAmounts, param)` through the Core Pool Comptroller/Unitroller routing. The receiver callback is `executeOperation(vTokens, amounts, premiums, initiator, onBehalf, param)`.

**Critical eligibility constraint:** the initiating contract must be authorized in Venus' flash-loan authorization mapping. If initiator differs from `onBehalf`, delegation is also required. A normal user wallet cannot assume it can call this flow directly. Confirm current authorization, selector routing, pause flags, market enablement, vToken implementation, fees, cash, caps, and market listing at a pinned block. The docs describe hybrid settlement: unpaid amounts may become ordinary debt if all borrow checks pass; do not rely on this behavior for arbitrage repayment.

The documentation warns that a published facet address/build is not proof of current routing. Resolve the active selector route and implementation on-chain at the block used for simulation.

### DODO — DEX liquidity venue, not assumed to be the lender

Official project: https://docs.dodoex.io/
BNB Chain overview: https://www.bnbchain.org/en/blog/bnb-chain-market-making-landscape-liquidity-venues-how-to-integrate

DODO is a PMM trading/liquidity venue. Treat it as a possible swap venue until a specific BNB Chain flash-loan product, contract, asset support, callback, and repayment specification are independently verified. Do not list it as a confirmed lender merely because it is a DEX.

### PancakeSwap / Biswap / other DEXs

These are candidate liquidity venues, not lender integrations by default. Router quotes, pool reserves, fee tiers, and deployed router addresses must be sourced from each protocol's current official deployment documentation. The live market feed is discovery only.

## Manual provider connection workflow

1. Select the exact provider and product (Core Pool vs isolated pool; flash loan vs collateralized borrow).
2. Obtain official docs, BNB Chain deployment registry, verified source/ABI, and current contract addresses.
3. Verify chain ID, active proxy/facet routing, implementation bytecode, supported token/vToken, decimals, liquidity/cash, per-market enablement, fee, pause state, and caller authorization at a pinned block.
4. Implement a dedicated adapter under `web/src/bridge/providers/<provider>.js`; do not put private keys, seed phrases, or unrestricted RPC/API secrets in browser code.
5. Implement the receiver callback with strict lender authentication, initiator authentication, asset/amount/fee checks, reentrancy protection, safe approvals, and repayment balance checks.
6. Use a server-side or private RPC configuration for reads where required. Keep secrets in deployment secrets, never Vite `VITE_*` variables.
7. Add fork tests against the exact BNB Chain block and provider deployment. Test reverts, insufficient liquidity, fee changes, pause, malicious callback, token transfer quirks, slippage, gas spikes, and failed repayment.
8. Run static analysis, independent review/audit, and a small controlled test before any mainnet value. Start with read-only mode and explicit user-signed transactions.

## 5S reuse boundary

Keep this repository separate from 5S. Expose clean read-only market/liquidity observations through a documented API contract so the 5S terminal can consume them later. Do not share wallet keys, signer services, or transaction execution permissions between projects. 5S can reuse market intelligence and protocol metadata without inheriting this project's flash-loan execution risk.

## Current status

- Live indexed market feed: implemented in the dashboard; verify runtime availability and browser network access after deployment.
- Venus indexed market/pool API: implemented; indexed data is not authoritative for transaction safety.
- Lender adapter: intentionally not connected. Venus caller authorization and current contract routing must be verified before integration.
- Transaction execution: disabled.
