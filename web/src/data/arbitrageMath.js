/**
 * Conservative, integer-only arbitrage accounting.
 *
 * All amounts must be expressed in the same token's smallest units (for
 * example, USDT's 18 decimals on BNB Chain). Never pass JS floating-point
 * token amounts. quoteOut is the router's quoted output BEFORE the explicit
 * slippage reserve below. Gas must already be converted to the same quote
 * currency using a fresh native-token/USD observation.
 *
 * This is an accounting guard, not a quote source or execution simulator.
 */
const BPS = 10_000n;

function asUint(value, name) {
  let parsed;
  try {
    parsed = BigInt(value);
  } catch {
    throw new TypeError(`${name} must be an integer string or BigInt`);
  }
  if (parsed < 0n) throw new RangeError(`${name} cannot be negative`);
  return parsed;
}

export function calculateNetArbitrage({
  principal,
  quoteOut,
  flashFee,
  gasCost,
  otherCosts = 0n,
  slippageBps = 0
}) {
  const p = asUint(principal, "principal");
  const out = asUint(quoteOut, "quoteOut");
  const fee = asUint(flashFee, "flashFee");
  const gas = asUint(gasCost, "gasCost");
  const extra = asUint(otherCosts, "otherCosts");

  if (p === 0n) throw new RangeError("principal must be greater than zero");
  if (!Number.isInteger(slippageBps) || slippageBps < 0 || slippageBps >= 10_000) {
    throw new RangeError("slippageBps must be an integer from 0 to 9999");
  }

  // Round the haircut upward so the reserve is never understated.
  const slippageReserve = (out * BigInt(slippageBps) + BPS - 1n) / BPS;
  const conservativeOut = out - slippageReserve;
  const totalCosts = fee + gas + extra;
  const breakEvenOutput = p + totalCosts;
  const netProfit = conservativeOut - breakEvenOutput;

  return Object.freeze({
    principal: p.toString(),
    quotedOutput: out.toString(),
    slippageReserve: slippageReserve.toString(),
    conservativeOutput: conservativeOut.toString(),
    flashFee: fee.toString(),
    gasCost: gas.toString(),
    otherCosts: extra.toString(),
    totalCosts: totalCosts.toString(),
    breakEvenOutput: breakEvenOutput.toString(),
    netProfit: netProfit.toString(),
    profitable: netProfit > 0n,
    // Zero means exactly break-even; negative means the trade must be rejected.
    status: netProfit > 0n ? "positive_after_buffers" : netProfit === 0n ? "break_even" : "unprofitable"
  });
}
