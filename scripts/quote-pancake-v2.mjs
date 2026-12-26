#!/usr/bin/env node
/**
 * Read-only PancakeSwap V2 round-trip quote probe on BNB Smart Chain.
 *
 * Calls the verified V2 router's getAmountsOut via eth_call only.
 * No wallet, approvals, signing, or transactions.
 *
 * This is a route/quote plumbing test, NOT cross-DEX arbitrage. A same-router
 * round trip is expected to lose value to pool fees and price impact. It is
 * useful for validating raw-unit quoting before adding independently verified
 * second-venue routers and flash-lender settlement.
 */
const CHAIN_ID = 56;
const USDT = "0x55d398326f99059fF775485246999027B3197955".toLowerCase();
const PANCAKE_V2_ROUTER = "0x10ED43C718714eb63d5aA57B78B54704E256024E";
const RPC_URL = process.env.BSC_RPC_URL || "https://bsc-dataseed.binance.org/";
const AMOUNT_USDT = process.env.QUOTE_USDT || "100";
const MAX_TOKENS = Math.min(30, Math.max(1, Number(process.env.MAX_TOKENS || 15)));
const MIN_LIQUIDITY_USD = Number(process.env.MIN_LIQUIDITY_USD || 25000);
const GET_AMOUNTS_OUT = "0xd06ca61f";
let id = 0;

function encodeUint(value) {
  return BigInt(value).toString(16).padStart(64, "0");
}
function encodeAddress(value) {
  if (!/^0x[0-9a-fA-F]{40}$/.test(value)) throw new Error("Invalid token address");
  return value.slice(2).toLowerCase().padStart(64, "0");
}
function encodePathCall(amountIn, path) {
  // ABI: getAmountsOut(uint256 amountIn, address[] path)
  const head = encodeUint(amountIn) + encodeUint(64);
  const tail = encodeUint(path.length) + path.map(encodeAddress).join("");
  return GET_AMOUNTS_OUT + head + tail;
}
function decodeAmounts(data, expectedLength) {
  if (!data || !data.startsWith("0x")) throw new Error("Invalid router response");
  const hex = data.slice(2);
  if (hex.length < 128) throw new Error("Router returned malformed ABI data");
  const offset = Number(BigInt("0x" + hex.slice(0, 64)));
  const start = offset * 2;
  const length = Number(BigInt("0x" + hex.slice(start, start + 64)));
  if (length !== expectedLength) throw new Error("Router returned unexpected path length");
  const values = [];
  for (let i = 0; i < length; i++) {
    const word = hex.slice(start + 64 + i * 64, start + 128 + i * 64);
    if (word.length !== 64) throw new Error("Truncated router quote");
    values.push(BigInt("0x" + word));
  }
  return values;
}
async function rpc(method, params) {
  const response = await fetch(RPC_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: ++id, method, params })
  });
  if (!response.ok) throw new Error(`RPC HTTP ${response.status}`);
  const body = await response.json();
  if (body.error) throw new Error(body.error.message || "RPC error");
  return body.result;
}
async function quote(path, amountIn) {
  const result = await rpc("eth_call", [{
    to: PANCAKE_V2_ROUTER,
    data: encodePathCall(amountIn, path)
  }, "latest"]);
  return decodeAmounts(result, path.length);
}
async function main() {
  const [chain, response] = await Promise.all([
    rpc("eth_chainId", []),
    fetch(`https://api.dexscreener.com/token-pairs/v1/bsc/${USDT}`, {
      headers: { accept: "application/json" }
    })
  ]);
  if (Number(BigInt(chain)) !== CHAIN_ID) throw new Error("RPC is not BNB Smart Chain (chainId 56)");
  if (!response.ok) throw new Error(`DexScreener HTTP ${response.status}`);
  const pairs = await response.json();
  if (!Array.isArray(pairs)) throw new Error("Unexpected market discovery response");

  const tokens = new Map();
  for (const p of pairs) {
    if (p?.chainId !== "bsc" || Number(p?.liquidity?.usd || 0) < MIN_LIQUIDITY_USD) continue;
    const base = p.baseToken?.address?.toLowerCase();
    const quoteToken = p.quoteToken?.address?.toLowerCase();
    const token = base === USDT ? quoteToken : quoteToken === USDT ? base : null;
    if (!token || token === USDT || !/^0x[0-9a-f]{40}$/.test(token)) continue;
    if (!tokens.has(token)) tokens.set(token, {
      token,
      symbol: base === USDT ? p.quoteToken?.symbol : p.baseToken?.symbol,
      discoveredDex: p.dexId || "unknown",
      indexedLiquidityUsd: Number(p.liquidity.usd)
    });
  }

  const amountIn = BigInt(Math.round(Number(AMOUNT_USDT) * 1e18));
  if (amountIn <= 0n) throw new Error("QUOTE_USDT must be positive");
  const candidates = [...tokens.values()].slice(0, MAX_TOKENS);
  const results = [];
  for (const item of candidates) {
    try {
      const amounts = await quote([USDT, item.token, USDT], amountIn);
      const returned = amounts[2];
      const delta = returned - amountIn;
      results.push({
        symbol: item.symbol || "unknown",
        token: item.token,
        discoveredDex: item.discoveredDex,
        inputUSDT: AMOUNT_USDT,
        outputUSDT: (Number(returned) / 1e18).toFixed(8),
        grossDeltaUSDT: (Number(delta) / 1e18).toFixed(8),
        grossReturnPct: (Number(delta) / Number(amountIn) * 100).toFixed(5)
      });
    } catch (error) {
      results.push({
        symbol: item.symbol || "unknown",
        token: item.token,
        quoteStatus: "no PancakeSwap V2 route",
        reason: error.message
      });
    }
  }
  console.log(`BNB Chain verified. PancakeSwap V2 read-only quote probe; input ${AMOUNT_USDT} USDT.`);
  console.table(results.map(({ token, ...row }) => row));
  console.log("This is a same-router round trip, not arbitrage. Output excludes gas and any lender fee.");
  console.log("A real opportunity requires independent venue routes, fresh executable quotes, transaction simulation and positive net profit after every cost.");
}
main().catch(error => {
  console.error("Quote probe stopped:", error.message);
  process.exitCode = 1;
});
