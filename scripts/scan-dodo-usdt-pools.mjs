#!/usr/bin/env node
/**
 * Read-only DODO V2 BNB Chain USDT pool discovery.
 * Queries the official DVM/DPP/DSP factories and verifies returned pool bytecode,
 * token identities and live ERC-20 balances at the selected latest block.
 * This does not quote swaps, calculate DODO's flash-loan equalization fee, or execute.
 */
import { Contract, JsonRpcProvider, getAddress } from "ethers";

const RPC = process.env.BSC_RPC_URL || "https://bsc-dataseed.binance.org/";
const USDT = getAddress("0x55d398326f99059fF775485246999027B3197955");
const MIN_LIQUIDITY_USD = Number(process.env.MIN_LIQUIDITY_USD || 10000);
const MAX_TOKENS = Math.min(100, Math.max(1, Number(process.env.MAX_TOKENS || 50)));
const FACTORIES = [
  { type: "DVM", address: "0x790B4A80Fb1094589A3c0eFC8740aA9b0C1733fB" },
  { type: "DPP", address: "0xd9CAc3D964327e47399aebd8e1e6dCC4c251DaAE" },
  { type: "DSP", address: "0x0fb9815938Ad069Bf90E14FE6C596c514BEDe767" }
];
const factoryAbi = ["function getDODOPool(address baseToken,address quoteToken) view returns (address[] machines)"];
const poolAbi = ["function _BASE_TOKEN_() view returns (address)", "function _QUOTE_TOKEN_() view returns (address)"];
const erc20Abi = ["function balanceOf(address) view returns (uint256)", "function decimals() view returns (uint8)", "function symbol() view returns (string)"];

async function main() {
  const provider = new JsonRpcProvider(RPC, 56, { staticNetwork: true });
  const network = await provider.getNetwork();
  if (network.chainId !== 56n) throw new Error(`Wrong chain ID: ${network.chainId}`);
  const block = await provider.getBlockNumber();
  const response = await fetch(`https://api.dexscreener.com/token-pairs/v1/bsc/${USDT}`);
  if (!response.ok) throw new Error(`DexScreener HTTP ${response.status}`);
  const pairs = await response.json();
  if (!Array.isArray(pairs)) throw new Error("Unexpected DexScreener response");

  const candidates = new Map();
  for (const pair of pairs) {
    if (pair?.chainId !== "bsc" || Number(pair?.liquidity?.usd || 0) < MIN_LIQUIDITY_USD) continue;
    const base = pair.baseToken?.address;
    const quote = pair.quoteToken?.address;
    const token = base?.toLowerCase() === USDT.toLowerCase() ? quote : quote?.toLowerCase() === USDT.toLowerCase() ? base : null;
    if (!token || token.toLowerCase() === USDT.toLowerCase()) continue;
    const key = token.toLowerCase();
    const previous = candidates.get(key);
    if (!previous || Number(pair.liquidity.usd) > previous.liquidityUsd) {
      candidates.set(key, { address: getAddress(token), symbol: base?.toLowerCase() === USDT.toLowerCase() ? pair.quoteToken?.symbol : pair.baseToken?.symbol, liquidityUsd: Number(pair.liquidity.usd) });
    }
  }

  const results = [];
  for (const token of [...candidates.values()].slice(0, MAX_TOKENS)) {
    for (const factoryInfo of FACTORIES) {
      const factory = new Contract(factoryInfo.address, factoryAbi, provider);
      for (const [base, quote] of [[USDT, token.address], [token.address, USDT]]) {
        try {
          const pools = await factory.getDODOPool(base, quote, { blockTag: block });
          for (const poolAddress of pools) {
            const code = await provider.getCode(poolAddress, block);
            if (code === "0x") continue;
            const pool = new Contract(poolAddress, poolAbi, provider);
            const [poolBase, poolQuote] = await Promise.all([
              pool._BASE_TOKEN_({ blockTag: block }),
              pool._QUOTE_TOKEN_({ blockTag: block })
            ]);
            const baseToken = new Contract(poolBase, erc20Abi, provider);
            const quoteToken = new Contract(poolQuote, erc20Abi, provider);
            const [baseBalance, quoteBalance, baseSymbol, quoteSymbol, baseDecimals, quoteDecimals] = await Promise.all([
              baseToken.balanceOf(poolAddress, { blockTag: block }),
              quoteToken.balanceOf(poolAddress, { blockTag: block }),
              baseToken.symbol({ blockTag: block }).catch(() => "?"),
              quoteToken.symbol({ blockTag: block }).catch(() => "?"),
              baseToken.decimals({ blockTag: block }),
              quoteToken.decimals({ blockTag: block })
            ]);
            results.push({
              poolType: factoryInfo.type,
              pool: poolAddress,
              baseToken: getAddress(poolBase),
              baseSymbol,
              baseBalance: baseBalance.toString(),
              baseDecimals: Number(baseDecimals),
              quoteToken: getAddress(poolQuote),
              quoteSymbol,
              quoteBalance: quoteBalance.toString(),
              quoteDecimals: Number(quoteDecimals),
              discoveredToken: token.symbol || token.address,
              indexedLiquidityUsd: token.liquidityUsd
            });
          }
        } catch (error) {
          // Factories may reject an unsupported ordering; continue discovery.
        }
      }
    }
  }
  console.log(`BNB Chain 56 · pinned latest block ${block} · USDT ${USDT}`);
  console.table(results);
  console.log(`Found ${results.length} DODO V2 pool(s) across DVM/DPP/DSP factories.`);
  console.log("Read-only discovery only. Balances are raw units; no USD valuation, executable swap quote, lender-fee preview or transaction simulation is performed.");
}
main().catch((error) => { console.error("DODO pool scan stopped:", error.message); process.exitCode = 1; });
