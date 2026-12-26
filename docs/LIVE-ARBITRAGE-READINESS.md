# Live BNB Chain USDT Arbitrage — Readiness Plan

## Current truth

The existing Hardhat executor and lender tests use local mocks. The browser market feed is discovery data, not an executable quote. No mainnet lender adapter, swap route, signer, or transaction-submission path is enabled. Do not deploy the existing mock executor or treat dashboard P&L as real profit.

## Provider comparison

### DODO V2 — first integration candidate, not yet approved for production

Official BNB Chain deployment references list:
- DODOZoo: `0xCA459456a45e300AA7EF447DBB60F87CCcb42828`
- DVMFactory: `0x790B4A80Fb1094589A3c0eFC8740aA9b0C1733fB`
- DPPFactory: `0xd9CAc3D964327e47399aebd8e1e6dCC4c251DaAE`
- DSPFactory: `0x0fb9815938Ad069Bf90E14FE6C596c514BEDe767`

DODO V2 pool flash loans use `flashLoan(baseAmount, quoteAmount, assetTo, data)` and a pool-type-specific callback: `DVMFlashLoanCall`, `DPPFlashLoanCall`, or `DSPFlashLoanCall`. The pool checks its post-callback balances; a losing repayment state reverts. The fee is determined by the pool's preview/equalization behavior, so do not hardcode a universal fee.

Before using any pool, discover it from the official factory, verify chain ID and runtime bytecode, read its base/quote tokens, check live balances and pool state, and execute a fork simulation at a pinned block. A factory or proxy address in documentation is not proof that a particular USDT pool is liquid or safe today.

### Venus Core Pool — gated alternative

Venus documents `executeFlashLoan(onBehalf, receiver, vTokens, underlyingAmounts, param)` with an `executeOperation` receiver callback. The initiating contract must be authorized in the Core Comptroller; delegation may also be required. Verify live authorization, pause state, market listing/enablement, cash, fee, caps, and implementation at one block.

Venus has hybrid settlement: an unpaid remainder can become ordinary debt if borrowing checks pass. Our arbitrage receiver must explicitly require full principal-plus-fee repayment and must never rely on debt conversion.

### Comparison conclusion

DODO is the first candidate to investigate because its documented pool callback is designed for pool-level flash borrowing and does not describe the same initiator whitelist gate as Venus. This is not a guarantee that any BNB Chain DODO pool currently has USDT liquidity or that the route is profitable. Venus remains conditional on live whitelist access.

## Required architecture before mainnet execution

1. **Discovery:** enumerate verified BNB Chain pools and USDT markets; record block number and observation time.
2. **Executable quotes:** request exact-input quotes from at least two independent swap venues for the same size. Indexed prices and 24-hour liquidity are not quotes.
3. **Repayment quote:** calculate the actual lender-specific repayment using the selected pool's live behavior; never use a guessed percentage.
4. **Net-profit gate:** subtract principal, lender fee, gas converted to USDT, swap/route fees, and conservative slippage/MEV reserve. Reject zero or negative net profit.
5. **Simulation:** simulate the exact calldata against a pinned mainnet-fork block, including the lender callback, both swaps, approvals, and full repayment. Require zero residual debt.
6. **Execution guard:** enforce min output, max gas, deadline, allowed token/router/pool addresses, callback authentication, reentrancy protection, and owner-only emergency pause.
7. **Operations:** use a separate signer, never expose private keys or seed phrases to the browser, cap transaction value, and monitor receipts/reverts. A failed transaction still costs gas.
8. **Security:** independent Solidity review and fork tests before any meaningful mainnet funds or automated execution.

## Profit calculation convention

All calculations must use integer token base units (USDT on BNB Chain uses 18 decimals). A candidate is executable only when:

`conservativeOutput > principal + lenderFee + gasCostInUSDT + otherCosts`

The helper in `web/src/data/arbitrageMath.js` applies an explicit slippage reserve using integer arithmetic. It does not fetch quotes, estimate gas, validate a lender, simulate calldata, or submit a transaction.

## Current implementation update

A separate `contracts/DODOV2FlashArbitrage.sol` now implements all three DODO V2 callback signatures and two sequential Uniswap-V2-compatible exact-input router swaps. It checks the configured pool, callback sender, borrowed token and amount, router allowlist, deadline, min-outs, repayment plus caller-supplied fee estimate, and minimum profit. The DODO pool performs its own final balance-restoration check after callback. Local mock coverage is in `test/DODOV2FlashArbitrage.test.js`.

This is an execution-core implementation, not a live-ready bot. The fee amount is currently an explicit request field; it is not automatically derived from DODO's PMM equalization preview. Live DODO pool identity/liquidity, router deployment compatibility, fee preview, transaction simulation, and mainnet-fork tests remain unverified. Never pass a guessed fee or deploy this contract with funds.

## Next engineering milestone

Build a BNB Chain DODO factory scanner for USDT pools and read each candidate's token pair, runtime code, PMM state, balances, and liquidity at one pinned block. Implement exact DODO flash-loan repayment preview and independent exact-input quotes on two allowlisted venues. Only then wire an atomic fork test using a deployed test instance and verify the callback against live protocol bytecode. Keep signing and mainnet submission disabled until those checks and an independent security review pass.
