const USDT_BSC = "0x55d398326f99059fF775485246999027B3197955";
const BSC_CHAIN = "56";

async function getJson(url) {
  const response = await fetch(url, { headers: { accept: "application/json" } });
  if (!response.ok) throw new Error(`HTTP ${response.status} from data provider`);
  return response.json();
}

/**
 * Public DexScreener market discovery. Values are indicative indexed market
 * observations, not executable swap quotes. Always obtain fresh router quotes
 * and simulate against an RPC before considering execution.
 */
export async function fetchBscDexMarkets() {
  const pairs = await getJson(`https://api.dexscreener.com/token-pairs/v1/bsc/${USDT_BSC}`);
  if (!Array.isArray(pairs)) throw new Error("Unexpected DexScreener response");
  return pairs
    .filter((p) => p.chainId === "bsc" && p.priceUsd && p.liquidity?.usd)
    .sort((a, b) => Number(b.liquidity.usd) - Number(a.liquidity.usd))
    .slice(0, 30)
    .map((p) => ({
      pairAddress: p.pairAddress,
      dexId: p.dexId,
      url: p.url,
      base: p.baseToken?.symbol || "—",
      quote: p.quoteToken?.symbol || "—",
      priceUsd: Number(p.priceUsd),
      liquidityUsd: Number(p.liquidity.usd),
      volume24h: Number(p.volume?.h24 || 0),
      priceChange24h: Number(p.priceChange?.h24 || 0),
      buys24h: Number(p.txns?.h24?.buys || 0),
      sells24h: Number(p.txns?.h24?.sells || 0),
      observedAt: new Date().toISOString()
    }));
}

/**
 * Venus' documented public API provides indexed lending-market/pool data.
 * It can lag chain state; it is for discovery/monitoring, never final
 * transaction validation. Contract reads at a pinned block remain mandatory.
 */
export async function fetchVenusMarkets() {
  const [markets, pools] = await Promise.all([
    getJson("https://api.venus.io/markets?chainId=56&limit=100"),
    getJson("https://api.venus.io/pools?chainId=56")
  ]);
  return { markets, pools, observedAt: new Date().toISOString() };
}
