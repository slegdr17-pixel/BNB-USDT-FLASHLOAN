const hre = require("hardhat");

async function main() {
  if (process.env.BSC_FORK !== "1") {
    throw new Error("Set BSC_FORK=1. This probe must run on the local Hardhat BSC fork, never on mainnet.");
  }

  const pool = process.env.DODO_POOL || "0xD5F05644EF5d0a36cA8C8B5177FfBd09eC63F92F";
  const amount = hre.ethers.parseUnits(process.env.PROBE_USDT || "1", 18);
  const [signer] = await hre.ethers.getSigners();
  const block = await hre.ethers.provider.getBlockNumber();

  console.log("LOCAL FORK ONLY — no mainnet transaction will be sent");
  console.log("Fork block:", block);
  console.log("DODO pool:", pool);
  console.log("Probe amount:", hre.ethers.formatUnits(amount, 18), "USDT");

  const Probe = await hre.ethers.getContractFactory("DODOV2FlashLoanProbe");
  const probe = await Probe.deploy(pool);
  await probe.waitForDeployment();

  const tx = await probe.borrowBase(amount);
  const receipt = await tx.wait();
  const callback = receipt.logs
    .map(log => { try { return probe.interface.parseLog(log); } catch { return null; } })
    .find(event => event && event.name === "ProbeCallback");

  console.log("RESULT: DODO flash-loan callback completed and principal was returned.");
  console.log("Callback base amount:", callback ? hre.ethers.formatUnits(callback.args.baseAmount, 18) : "not decoded");
  console.log("Gas used on local fork:", receipt.gasUsed.toString());
  console.log("This proves callback/repayment compatibility at this fork block only; it does not prove an arbitrage profit.");
}

main().catch(error => {
  console.error("DODO fork probe failed:", error.shortMessage || error.message);
  process.exitCode = 1;
});
