require("@nomicfoundation/hardhat-toolbox");

const forkEnabled = process.env.BSC_FORK === "1";
const forkUrl = process.env.BSC_RPC_URL || "https://bsc-rpc.publicnode.com";
const forking = forkEnabled
  ? {
      url: forkUrl,
      ...(process.env.BSC_FORK_BLOCK ? { blockNumber: Number(process.env.BSC_FORK_BLOCK) } : {})
    }
  : undefined;

module.exports = {
  solidity: {
    version: "0.8.24",
    settings: { optimizer: { enabled: true, runs: 200 } }
  },
  networks: {
    hardhat: {
      chainId: 31337,
      ...(forking ? { forking } : {})
    }
  },
  mocha: { timeout: 60000 }
};
