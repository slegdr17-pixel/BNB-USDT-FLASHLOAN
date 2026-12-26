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

The dashboard now has a **live read-only data mode**: it reads indexed BNB Chain USDT pair observations from DexScreener, public Venus market metadata, and verifies BNB Smart Chain RPC connectivity (chain ID 56 and latest block). It does not connect/sign with a wallet, borrow funds, or submit transactions. The fee/edge panel is a manual calculator, not a live arbitrage profitability engine.

### Lending-provider bridge

The integration boundary is `web/src/bridge/provider.js`. It is intentionally unconfigured so the project owner can select a lending provider later. Once selected, its adapter must be implemented against the provider's verified BNB Chain contracts, callback rules, fee model, and repayment requirements. Keep signing and private keys out of frontend code. A real execution path must also be secured and independently reviewed before handling funds.

## Live market data and provider adapters

The web terminal reads public BNB Chain USDT token-pair observations from the DexScreener token-pairs API, public Venus market metadata, and BSC JSON-RPC chain/block status. It refreshes every 30 seconds. These are indexed market observations (price, liquidity, volume and 24-hour change), not executable quotes. Execution must use fresh on-chain/router quotes and transaction simulation.

### Add any compatible lending provider

The lender bridge is an adapter registry in `web/src/bridge/provider.js`. Add a protocol-specific module and register an adapter with:

- `id`, `name`, and `chainId`
- `getAvailability(params)`
- `estimateRepayment(params)`
- `buildFlashLoanRequest(params)`

Each provider adapter must implement its own authorization, asset support, fee calculation, callback validation and repayment behavior. This makes the bridge extensible to different providers; it does not make different lending protocols ABI- or callback-compatible automatically. Keep secrets out of the browser. A secure server-side transaction builder/simulator and independent contract review are required before mainnet use.

## Read-only BNB Chain market scanner

A first live-data milestone verifies BNB Smart Chain (chain ID 56), discovers USDT pairs through DexScreener, and reads each pair's token addresses, decimals, and reserves directly through BSC JSON-RPC.

```bash
npm run scan:bsc
```

Optional environment settings:

- `BSC_RPC_URL`: override the public BSC RPC endpoint.
- `MIN_LIQUIDITY_USD`: minimum indexed liquidity threshold (default `10000`).
- `MAX_PAIRS`: maximum pairs to inspect (default `40`, hard maximum `100`).

The scanner is strictly read-only. It compares reserve-implied spot prices for the same token across venues. A displayed spread is only a discovery signal: it is not an executable quote and does not account for pool fees, route price impact, token transfer taxes, gas, flash-loan fees, block movement, or MEV. Never use this output alone to submit a transaction. The next milestone is protocol-specific router quoting and fork-based transaction simulation.

## PancakeSwap V2 quote probe (read-only)

```bash
npm run quote:pancake
```

This calls PancakeSwap V2 `getAmountsOut` on BNB Chain using `eth_call`, for a USDT → token → USDT route. Configure `QUOTE_USDT` (default 100), `MAX_TOKENS` (default 15, maximum 30), `MIN_LIQUIDITY_USD` (default 25000), and optionally `BSC_RPC_URL`.

This probe validates router quote encoding and raw-unit decoding. It deliberately tests a same-router round trip, not arbitrage; the result should normally be negative because the same pools charge fees and incur price impact. It is not an executable quote guarantee and excludes gas, flash-loan fees, MEV, and block movement. The verified PancakeSwap V2 router address is documented in PancakeSwap-related developer references; confirm deployed bytecode and chain ID again before any future write path.


## Read-only DODO V2 USDT pool discovery

```bash
npm run scan:dodo
```

The scanner queries the documented BNB Chain DVM, DPP and DSP factories for candidate USDT pairs discovered from the BNB Chain token-pair index, then checks returned pool bytecode, token identities and current token balances at one block. Configure `BSC_RPC_URL`, `MIN_LIQUIDITY_USD` (default 10000), and `MAX_TOKENS` (default 50, maximum 100). This is pool discovery only: it does not establish that a pool supports a particular flash-loan amount or calculate the DODO equalization fee.

## DODO V2 execution core (new, mock-tested path)

The repository now includes `contracts/DODOV2FlashArbitrage.sol`, a separate DODO V2 receiver/executor. It implements the protocol-specific `DVMFlashLoanCall`, `DPPFlashLoanCall`, and `DSPFlashLoanCall` callbacks and uses an allowlist of Uniswap-V2-compatible swap routers. It validates the callback pool/sender, requested asset and amount, route, deadline, minimum swap outputs, repayment amount, and minimum profit. Existing executor balances cannot subsidize a losing route.

The contract takes a conservative lender-fee estimate in loan-token base units as part of the execution request. DODO independently checks pool balance restoration after the callback; an underestimated fee causes the pool transaction to revert. The fee is **not** automatically quoted by this contract. Do not guess it.

Mock coverage is in `test/DODOV2FlashArbitrage.test.js`, with mock DODO callback pool and mock V2 routers. These tests validate our callback/accounting logic only; they do not prove compatibility with a live DODO pool, live router, or a profitable BNB Chain route.

**Still not enabled:** no mainnet deployment, no wallet signer, no private-key handling, no verified live USDT DODO pool selection, no automated DODO fee preview, no two-venue live executable quote engine, no fork simulation, and no transaction submission service. The next required work is live pool discovery/verification, exact DODO fee/repayment simulation, independently sourced router quotes, fork tests at a pinned block, and security review. Do not deploy or fund this contract yet.

## Cross-router executable quote scanner (read-only)

A new `npm run scan:cross-router` probe requests exact-input quotes from two configured Uniswap-V2-compatible routers on BNB Chain. It buys a token through PancakeSwap V2 and quotes selling that exact token amount through a second router, then checks the reverse direction. It uses router `getAmountsOut` calls via read-only RPC.

Set `SECOND_V2_ROUTER` to a separately verified BNB Chain V2-compatible router address and optionally `SECOND_V2_NAME`. The scanner intentionally refuses to assume an unverified second venue. Example:

```bash
SECOND_V2_ROUTER=0x... SECOND_V2_NAME="Verified Venue" npm run scan:cross-router
```

Optional: `QUOTE_USDT` (default 100), `MAX_TOKENS` (default 15, maximum 30), `MIN_LIQUIDITY_USD` (default 25000), and `BSC_RPC_URL`.

This is a live quote probe, not an arbitrage executor or proof of profit. Quotes are sequential read-only calls and can observe different state if the chain moves. Gross output excludes gas, DODO flash-loan equalization fee, slippage reserve, MEV, token transfer taxes and block movement. Before any transaction path, verify router bytecode and factory, quote the actual lender repayment, estimate gas, pin a block, simulate the exact atomic calldata on a fork, and enforce a conservative net-profit threshold. No wallet or signing is used.

## Pinned-block DODO V2 pool inspection

After discovering candidate pools, inspect a specific candidate with:

```bash
DODO_POOL=0x... npm run inspect:dodo
```

Optional: set `DODO_TRADER` to the wallet address that will initiate the flash loan (defaults to the zero address for fee-model inspection). The inspector verifies BNB Chain ID, pool bytecode, base/quote token identities, USDT side, reserves, actual token balances, PMM state, and user trade fee rates when exposed. All reads are pinned to one block.

**Important:** this is not a flash-loan fee calculator. DODO's post-callback equalization check depends on the exact resulting pool balances and PMM pricing. Do not treat LP/maintainer swap fee rates as the flash-loan fee. Exact repayment must be established by simulating the complete transaction on a pinned BNB Chain fork.


## Local BNB Chain fork: DODO callback probe

This opt-in probe borrows a small amount from a selected DODO V2 pool on a local Hardhat fork, returns the principal in the protocol callback, and reports whether the pool accepts the callback and repayment at the forked block. It does not submit a mainnet transaction and does not test an arbitrage route or profitability.

```bash
export BSC_RPC_URL="https://bsc-rpc.publicnode.com"
export BSC_FORK=1
export DODO_POOL="0xD5F05644EF5d0a36cA8C8B5177FfBd09eC63F92F"
export PROBE_USDT=1
npm install
npm run probe:dodo
```

Optional: set `BSC_FORK_BLOCK` to pin a historical block. The probe contract is a test harness only; do not deploy it to mainnet or send it funds.
