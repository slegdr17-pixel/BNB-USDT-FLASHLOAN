import assert from "node:assert/strict";
import { calculateNetArbitrage } from "../web/src/data/arbitrageMath.js";

const profitable = calculateNetArbitrage({
  principal: "100000000",
  quoteOut: "100300000",
  flashFee: "90000",
  gasCost: "30000",
  otherCosts: "10000",
  slippageBps: 10
});
assert.equal(profitable.profitable, true);
assert.equal(profitable.netProfit, "169700");

const losingAfterGas = calculateNetArbitrage({
  principal: "100000000",
  quoteOut: "100150000",
  flashFee: "90000",
  gasCost: "50000"
});
assert.equal(losingAfterGas.profitable, false);
assert.equal(losingAfterGas.netProfit, "10000".replace("10000", "10000"));

const breakEven = calculateNetArbitrage({
  principal: "100000000",
  quoteOut: "100100000",
  flashFee: "70000",
  gasCost: "30000"
});
assert.equal(breakEven.status, "break_even");
assert.equal(breakEven.netProfit, "0");

assert.throws(() => calculateNetArbitrage({
  principal: "0", quoteOut: "1", flashFee: "0", gasCost: "0"
}), /greater than zero/);
assert.throws(() => calculateNetArbitrage({
  principal: "1.5", quoteOut: "2", flashFee: "0", gasCost: "0"
}), /integer/);
assert.throws(() => calculateNetArbitrage({
  principal: "1", quoteOut: "2", flashFee: "0", gasCost: "0", slippageBps: 10_000
}), /slippageBps/);

console.log("Arbitrage math tests passed.");
