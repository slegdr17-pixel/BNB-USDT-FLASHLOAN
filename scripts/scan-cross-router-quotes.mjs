#!/usr/bin/env node
/**
 * Read-only cross-router quote scanner for BNB Chain.
 * Quotes USDT -> token on router A, then token -> USDT on router B.
 * It never signs or submits transactions. Gross spread is NOT net profit:
 * gas, lender fee, slippage, MEV, taxes and block movement are not included.
 */
import { Contract, JsonRpcProvider, getAddress, formatUnits, parseUnits } from "ethers";

const CHAIN_ID = 56;
const RPC = process.env.BSC_RPC_URL || "https://bsc-dataseed.binance.org/";
const USDT = getAddress("0x55d398326f99059fF775485246999027B3197955");
const PANCAKE_V2 = getAddress("0x10ED43C718714eb63d5aA57B78B54704E256024E");
const ROUTERS = [
  { name: "PancakeSwap V2", address: PANCAKE_V2 },
  ...(process.env.SECOND_V2_ROUTER ? [{ name: process.env.SECOND_V2_NAME || "Second V2 router", address: getAddress(process.env.SECOND_V2_ROUTER) }] : [])
];
const INPUT_USDT = process.env.QUOTE_USDT || "100";
const MIN_LIQUIDITY_USD = Number(process.env.MIN_LIQUIDITY_USD || 25000);
const MAX_TOKENS = Math.min(30, Math.max(1, Number(process.env.MAX_TOKENS || 15)));
const routerAbi = ["function getAmountsOut(uint256 amountIn,address[] calldata path) view returns (uint256[] memory)"];
const erc20Abi = ["function decimals() view returns (uint8)"];

async function main() {
  if (ROUTERS.length < 2) {
    throw new Error("Set SECOND_V2_ROUTER to a verified BNB Chain V2-compatible router address. No unverified router is assumed.");
  }
  const provider = new JsonRpcProvider(RPC, CHAIN_ID, { staticNetwork: true });
  const network = await provider.getNetwork();
  if (network.chainId !== BigInt(CHAIN_ID)) throw new Error("RPC is not BNB Smart Chain");
  const block = await provider.getBlockNumber();
  const response = await fetch(`https://api.dexscreener.com/token-pairs/v1/bsc/${USDT}`);
  if (!response.ok) throw new Error(`DexScreener HTTP ${response.status}`);
  const pairs = await response.json();
  if (!Array.isArray(pairs)) throw new Error("Unexpected DexScreener response");

  const tokens = new Map();
  for (const pair of pairs) {
    if (pair?.chainId !== "bsc" || Number(pair?.liquidity?.usd || 0) < MIN_LIQUIDITY_USD) continue;
    const base = pair.baseToken?.address;
    const quote = pair.quoteToken?.address;
    const token = base?.toLowerCase() === USDT.toLowerCase() ? quote : quote?.toLowerCase() === USDT.toLowerCase() ? base : null;
    if (!token || token.toLowerCase() === USDT.toLowerCase()) continue;
    const key = token.toLowerCase();
    if (!tokens.has(key)) tokens.set(key, { address: getAddress(token), symbol: base?.toLowerCase() === USDT.toLowerCase() ? pair.quoteToken?.symbol : pair.baseToken?.symbol, liquidityUsd: Number(pair.liquidity.usd) });
  }

  const amountIn = parseUnits(INPUT_USDT, 18);
  const results = [];
  const failures = [];
  for (const token of [...tokens.values()].slice(0, MAX_TOKENS)) {
    try {
      const decimals = Number(await new Contract(token.address, erc20Abi, provider).decimals());
      if (decimals > 36) throw new Error("Unexpected token decimals");
      const tokenAmountByRouter = new Map();
      for (const routerInfo of ROUTERS) {
        const router = new Contract(routerInfo.address, routerAbi, provider);
        try {
          const amounts = await router.getAmountsOut(amountIn, [USDT, token.address]);
          tokenAmountByRouter.set(routerInfo.name, amounts[1]);
        } catch { /* route unavailable on this venue */ }
      }
      for (const buy of ROUTERS) {
        const bought = tokenAmountByRouter.get(buy.name);
        if (!bought) continue;
        for (const sell of ROUTERS) {
          if (sell.name === buy.name) continue;
          try {
            const router = new Contract(sell.address, routerAbi, provider);
            const amounts = await router.getAmountsOut(bought, [token.address, USDT]);
            const returned = amounts[1];
            const delta = returned - amountIn;
            results.push({
              token: token.symbol || token.address,
              buyVenue: buy.name,
              sellVenue: sell.name,
              inputUSDT: INPUT_USDT,
              outputUSDT: formatUnits(returned, 18),
              grossDeltaUSDT: formatUnits(delta, 18),
              grossReturnPct: (Number(delta) / Number(amountIn) * 100).toFixed(5),
              tokenDecimals: decimals,
              indexedLiquidityUSD: token.liquidityUsd
            });
          } catch { /* sell route unavailable */ }
        }
      }
    } catch (error) {
      failures.push({ token: token.symbol || token.address, reason: error.message });
    }
  }
  results.sort((a, b) => Number(b.grossDeltaUSDT) - Number(a.grossDeltaUSDT));
  console.log(`BNB Chain ${CHAIN_ID} | block ${block} | input ${INPUT_USDT} USDT`);
  console.log("Routers:", ROUTERS.map(r => `${r.name}=${r.address}`).join(" | "));
  console.table(results.slice(0, 20));
  console.log(`Candidates quoted: ${results.length}; token errors: ${failures.length}`);
  console.log("READ-ONLY GROSS QUOTES ONLY. Not net profit. No gas, DODO flash-loan fee, MEV, transfer-tax, slippage buffer or fork simulation included.");
  console.log("Before execution: verify router bytecode/factory, quote lender repayment, estimate gas, pin block, simulate exact atomic calldata, and enforce a conservative net-profit threshold.");
  if (failures.length) console.log("Token errors:", failures.slice(0, 10));
}
main().catch(error => { console.error("Cross-router scanner stopped:", error.message); process.exitCode = 1; });
