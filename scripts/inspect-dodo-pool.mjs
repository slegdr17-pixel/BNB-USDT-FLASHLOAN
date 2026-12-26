#!/usr/bin/env node
/**
 * Read-only DODO V2 pool inspector for BNB Chain.
 * Pins every read to one block and verifies chain, bytecode, token identity,
 * reserve/balance consistency, PMM state and (when exposed) user fee rates.
 *
 * IMPORTANT: this does NOT calculate the flash-loan equalization fee.
 * DODO calculates that after the callback from the pool's post-callback
 * balances and PMM state. Use an exact fork simulation for repayment sizing.
 */
import { Contract, JsonRpcProvider, getAddress, formatUnits, ZeroAddress } from "ethers";

const CHAIN_ID = 56n;
const RPC = process.env.BSC_RPC_URL || "https://bsc-dataseed.binance.org/";
const POOL_ADDRESS = process.env.DODO_POOL;
const TRADER = getAddress(process.env.DODO_TRADER || ZeroAddress);
const USDT = getAddress("0x55d398326f99059fF775485246999027B3197955");

const poolAbi = [
  "function _BASE_TOKEN_() view returns (address)",
  "function _QUOTE_TOKEN_() view returns (address)",
  "function _BASE_RESERVE_() view returns (uint112)",
  "function _QUOTE_RESERVE_() view returns (uint112)",
  "function getPMMStateForCall() view returns (uint256 i,uint256 K,uint256 B,uint256 Q,uint256 B0,uint256 Q0,uint256 R)",
  "function getUserFeeRate(address user) view returns (uint256 lpFeeRate,uint256 mtFeeRate)"
];
const tokenAbi = [
  "function symbol() view returns (string)",
  "function decimals() view returns (uint8)",
  "function balanceOf(address) view returns (uint256)"
];

async function main() {
  if (!POOL_ADDRESS) throw new Error("Set DODO_POOL to a candidate pool address from npm run scan:dodo.");
  const poolAddress = getAddress(POOL_ADDRESS);
  const provider = new JsonRpcProvider(RPC, Number(CHAIN_ID), { staticNetwork: true });
  const network = await provider.getNetwork();
  if (network.chainId !== CHAIN_ID) throw new Error(`Wrong chain ID: expected 56, received ${network.chainId}`);

  const block = await provider.getBlockNumber();
  const code = await provider.getCode(poolAddress, block);
  if (code === "0x") throw new Error("DODO_POOL has no contract bytecode at the pinned block.");

  const pool = new Contract(poolAddress, poolAbi, provider);
  const [baseAddressRaw, quoteAddressRaw, baseReserve, quoteReserve] = await Promise.all([
    pool._BASE_TOKEN_({ blockTag: block }),
    pool._QUOTE_TOKEN_({ blockTag: block }),
    pool._BASE_RESERVE_({ blockTag: block }),
    pool._QUOTE_RESERVE_({ blockTag: block })
  ]);
  const baseAddress = getAddress(baseAddressRaw);
  const quoteAddress = getAddress(quoteAddressRaw);
  if (baseAddress === quoteAddress) throw new Error("Pool reports identical base and quote tokens.");

  const base = new Contract(baseAddress, tokenAbi, provider);
  const quote = new Contract(quoteAddress, tokenAbi, provider);
  const [baseSymbol, baseDecimals, baseBalance, quoteSymbol, quoteDecimals, quoteBalance, pmm] = await Promise.all([
    base.symbol({ blockTag: block }).catch(() => "UNKNOWN"),
    base.decimals({ blockTag: block }),
    base.balanceOf(poolAddress, { blockTag: block }),
    quote.symbol({ blockTag: block }).catch(() => "UNKNOWN"),
    quote.decimals({ blockTag: block }),
    quote.balanceOf(poolAddress, { blockTag: block }),
    pool.getPMMStateForCall({ blockTag: block }).catch(() => null)
  ]);

  let userFeeRates = null;
  try {
    const [lpFeeRate, mtFeeRate] = await pool.getUserFeeRate(TRADER, { blockTag: block });
    userFeeRates = { lpFeeRate: lpFeeRate.toString(), mtFeeRate: mtFeeRate.toString(), scale: "1e18" };
  } catch {
    // Some pool variants do not expose this method.
  }

  const baseIsUsdt = baseAddress === USDT;
  const quoteIsUsdt = quoteAddress === USDT;
  const baseReserveFormatted = formatUnits(baseReserve, Number(baseDecimals));
  const quoteReserveFormatted = formatUnits(quoteReserve, Number(quoteDecimals));
  const baseBalanceFormatted = formatUnits(baseBalance, Number(baseDecimals));
  const quoteBalanceFormatted = formatUnits(quoteBalance, Number(quoteDecimals));

  console.log(JSON.stringify({
    network: "BNB Smart Chain",
    chainId: Number(network.chainId),
    block,
    pool: poolAddress,
    bytecodeBytes: (code.length - 2) / 2,
    usdt: USDT,
    isUsdtPair: baseIsUsdt || quoteIsUsdt,
    usdtSide: baseIsUsdt ? "BASE" : quoteIsUsdt ? "QUOTE" : "NOT_IN_POOL",
    base: { address: baseAddress, symbol: baseSymbol, decimals: Number(baseDecimals), reserve: baseReserveFormatted, balance: baseBalanceFormatted, reserveDelta: (baseBalance - baseReserve).toString() },
    quote: { address: quoteAddress, symbol: quoteSymbol, decimals: Number(quoteDecimals), reserve: quoteReserveFormatted, balance: quoteBalanceFormatted, reserveDelta: (quoteBalance - quoteReserve).toString() },
    pmmState: pmm ? Array.from(pmm, value => value.toString()) : null,
    userTradeFeeRates: userFeeRates,
    flashLoanFee: "NOT_COMPUTED",
    warning: "Pool metadata and trade fee rates are not the flash-loan equalization fee. DODO determines equalization after the callback using post-callback balances and PMM pricing. Never infer a repayment fee from these fields; fork-simulate the exact transaction."
  }, null, 2));

  if (!baseIsUsdt && !quoteIsUsdt) process.exitCode = 2;
}
main().catch(error => {
  console.error("DODO pool inspection stopped:", error.shortMessage || error.message);
  process.exitCode = 1;
});
