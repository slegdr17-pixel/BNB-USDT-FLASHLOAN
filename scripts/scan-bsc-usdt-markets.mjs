#!/usr/bin/env node
/**
 * Read-only BNB Smart Chain USDT market scanner.
 *
 * Discovers USDT pairs through DexScreener, then verifies pair tokens and
 * reserves directly from BSC JSON-RPC. It compares reserve-implied spot prices
 * across venues. These are NOT executable quotes and exclude swap fees,
 * transfer taxes, price impact, gas, flash-loan fees and MEV.
 *
 * Node.js 20+. No wallet, private key, signing, or transaction submission.
 */
const CHAIN_ID = 56;
const USDT = "0x55d398326f99059fF775485246999027B3197955".toLowerCase();
const RPC_URL = process.env.BSC_RPC_URL || "https://bsc-dataseed.binance.org/";
const API_URL = `https://api.dexscreener.com/token-pairs/v1/bsc/${USDT}`;
const MIN_LIQUIDITY_USD = Number(process.env.MIN_LIQUIDITY_USD || 10000);
const MAX_PAIRS = Math.min(100, Math.max(1, Number(process.env.MAX_PAIRS || 40)));
const SELECTORS = {
  chainId: "0x",
  token0: "0x0dfe1681",
  token1: "0xd21220a7",
  reserves: "0x0902f1ac",
  decimals: "0x313ce567"
};

let rpcId = 0;
async function rpc(method, params) {
  const response = await fetch(RPC_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: ++rpcId, method, params })
  });
  if (!response.ok) throw new Error(`BSC RPC HTTP ${response.status}`);
  const body = await response.json();
  if (body.error) throw new Error(body.error.message || "BSC RPC error");
  return body.result;
}
function decodeAddress(hex) {
  if (!hex || hex === "0x" || hex.length < 66) throw new Error("Invalid address response");
  return `0x${hex.slice(-40)}`.toLowerCase();
}
function decodeUint(hex, word = 0) {
  const start = 2 + word * 64;
  const value = hex?.slice(start, start + 64);
  if (!value || value.length !== 64) throw new Error("Invalid uint response");
  return BigInt(`0x${value}`);
}
function units(value, decimals) {
  return Number(value) / (10 ** decimals);
}
async function ethCall(to, data) {
  return rpc("eth_call", [{ to, data }, "latest"]);
}
async function getPairState(pairAddress) {
  const [token0Raw, token1Raw, reservesRaw] = await Promise.all([
    ethCall(pairAddress, SELECTORS.token0),
    ethCall(pairAddress, SELECTORS.token1),
    ethCall(pairAddress, SELECTORS.reserves)
  ]);
  const token0 = decodeAddress(token0Raw);
  const token1 = decodeAddress(token1Raw);
  if (token0 !== USDT && token1 !== USDT) throw new Error("Pair is not the configured BSC USDT market");
  const [d0Raw, d1Raw] = await Promise.all([
    ethCall(token0, SELECTORS.decimals),
    ethCall(token1, SELECTORS.decimals)
  ]);
  const decimals0 = Number(decodeUint(d0Raw));
  const decimals1 = Number(decodeUint(d1Raw));
  if (decimals0 > 36 || decimals1 > 36) throw new Error("Unexpected token decimals");
  const reserve0 = decodeUint(reservesRaw, 0);
  const reserve1 = decodeUint(reservesRaw, 1);
  const reserve0Human = units(reserve0, decimals0);
  const reserve1Human = units(reserve1, decimals1);
  if (reserve0Human <= 0 || reserve1Human <= 0) throw new Error("Empty pair reserves");
  const usdtIs0 = token0 === USDT;
  const tokenReserve = usdtIs0 ? reserve1Human : reserve0Human;
  const usdtReserve = usdtIs0 ? reserve0Human : reserve1Human;
  return {
    token: usdtIs0 ? token1 : token0,
    tokenReserve,
    usdtReserve,
    spotUsdtPerToken: usdtReserve / tokenReserve
  };
}

async function main() {
  const [chainIdHex, response] = await Promise.all([
    rpc("eth_chainId", []),
    fetch(API_URL, { headers: { accept: "application/json" } })
  ]);
  if (Number(BigInt(chainIdHex)) !== CHAIN_ID) throw new Error("RPC endpoint is not BNB Smart Chain (chainId 56)");
  if (!response.ok) throw new Error(`DexScreener HTTP ${response.status}`);
  const discovered = await response.json();
  if (!Array.isArray(discovered)) throw new Error("Unexpected DexScreener response");
  const candidates = discovered
    .filter(p => p?.chainId === "bsc" && p?.pairAddress && Number(p?.liquidity?.usd || 0) >= MIN_LIQUIDITY_USD)
    .slice(0, MAX_PAIRS);

  console.log(`BSC chain verified. Discovered ${candidates.length} USDT pairs; reading on-chain reserves...`);
  const verified = [];
  const failures = [];
  // Small concurrency to avoid overwhelming public RPC endpoints.
  for (let i = 0; i < candidates.length; i += 5) {
    const batch = candidates.slice(i, i + 5);
    const results = await Promise.all(batch.map(async p => {
      try {
        const state = await getPairState(p.pairAddress);
        return {
          pairAddress: p.pairAddress,
          dex: p.dexId || "unknown",
          url: p.url || "",
          symbol: p.baseToken?.address?.toLowerCase() === state.token ? p.baseToken?.symbol : p.quoteToken?.symbol,
          token: state.token,
          liquidityUsdIndexed: Number(p.liquidity?.usd || 0),
          ...state
        };
      } catch (error) {
        failures.push({ pair: p.pairAddress, reason: error.message });
        return null;
      }
    }));
    verified.push(...results.filter(Boolean));
  }

  const byToken = new Map();
  for (const row of verified) {
    const list = byToken.get(row.token) || [];
    list.push(row);
    byToken.set(row.token, list);
  }
  const spreads = [];
  for (const [token, markets] of byToken) {
    if (markets.length < 2) continue;
    markets.sort((a, b) => a.spotUsdtPerToken - b.spotUsdtPerToken);
    const low = markets[0];
    const high = markets[markets.length - 1];
    const spreadPct = ((high.spotUsdtPerToken / low.spotUsdtPerToken) - 1) * 100;
    spreads.push({
      token,
      symbol: high.symbol || low.symbol || "unknown",
      lowVenue: low.dex,
      lowPrice: low.spotUsdtPerToken,
      highVenue: high.dex,
      highPrice: high.spotUsdtPerToken,
      grossSpotSpreadPct: spreadPct,
      lowPair: low.pairAddress,
      highPair: high.pairAddress
    });
  }
  spreads.sort((a, b) => b.grossSpotSpreadPct - a.grossSpotSpreadPct);

  console.log("\nTOP RESERVE-IMPLIED SPREADS (NOT EXECUTABLE QUOTES)");
  console.table(spreads.slice(0, 20).map(x => ({
    symbol: x.symbol,
    spreadPct: x.grossSpotSpreadPct.toFixed(3),
    buyVenue: x.lowVenue,
    buySpot: x.lowPrice.toPrecision(7),
    sellVenue: x.highVenue,
    sellSpot: x.highPrice.toPrecision(7)
  })));
  console.log(`\nVerified pairs: ${verified.length}; rejected/unreadable: ${failures.length}`);
  console.log("WARNING: A positive spot spread is not proof of arbitrage or profit.");
  console.log("Next gate: exact-input/exact-output router quotes, fee-on-transfer checks, gas estimation, block-pinned fork simulation, and MEV analysis.");
  if (failures.length) console.log("Pair read failures:", JSON.stringify(failures.slice(0, 10), null, 2));
}

main().catch(error => {
  console.error("Scanner stopped:", error.message);
  process.exitCode = 1;
});
