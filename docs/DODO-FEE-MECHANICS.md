# DODO V2 flash-loan fee mechanics

## Do not use a flat percentage

DODO V2 does not define the flash-loan fee as a universal fixed percentage of the borrowed amount. The pool transfers the requested base/quote assets, invokes the borrower callback, then checks the pool's post-callback balances against its pre-loan reserves. If one side is short, the pool prices an equalizing trade through its PMM query path and enforces that the resulting output covers the deficit. The PMM path includes pool LP and maintainer fee logic.

Official references:
- [DODO flash-loan guide](https://docs.dodoex.io/en/developer/contracts/dodo-v1-v2/guides/flash-loan)
- [DVMTrader.sol](https://github.com/DODOEX/contractV2/blob/main/contracts/DODOVendingMachine/impl/DVMTrader.sol)
- [DPPTrader.sol](https://github.com/DODOEX/contractV2/blob/main/contracts/DODOPrivatePool/impl/DPPTrader.sol)

## What the repository now checks

Run the read-only pool discovery first:

```bash
npm run scan:dodo
```

Then inspect a candidate pool:

```bash
DODO_POOL=0x... npm run inspect:dodo
```

The inspector pins reads to one BNB Chain block and checks deployed bytecode, base/quote token identities, USDT pairing, reserves, actual token balances, PMM state, and user trade fee rates where the pool exposes them.

## What it deliberately does not claim

The inspector does not calculate the flash-loan equalization fee. The definitive result depends on the exact post-callback pool balances and the pool's PMM state at execution. A pool's LP/maintainer swap fee rates are not, by themselves, the flash-loan fee.

Before enabling execution:
1. Select and verify the exact live DODO pool and supported token side.
2. Use the exact arbitrage calldata and a pinned BNB Chain fork to simulate the complete callback and pool post-check.
3. Record the actual repayment requirement and gas used from the simulation.
4. Enforce a net-profit floor after gas and a safety margin.
5. Re-run simulation against a fresh block immediately before any future transaction.

No mainnet execution is enabled by this change. Do not guess a fee, deploy the executor with funds, or treat a gross quote spread as profit.
