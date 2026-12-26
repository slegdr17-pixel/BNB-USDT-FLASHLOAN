const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("DODOV2FlashArbitrage (protocol callback + V2 router mocks)", function () {
  async function fixture() {
    const [owner, stranger] = await ethers.getSigners();
    const Token = await ethers.getContractFactory("MockERC20");
    const usdt = await Token.deploy("Mock USDT", "USDT", 18);
    const mid = await Token.deploy("Mock WBNB", "WBNB", 18);
    const Pool = await ethers.getContractFactory("MockDODOV2Pool");
    const pool = await Pool.deploy(await usdt.getAddress(), await mid.getAddress(), 5);
    const Router = await ethers.getContractFactory("MockV2Router");
    const buy = await Router.deploy(102, 100);
    const sell = await Router.deploy(102, 100);
    const Executor = await ethers.getContractFactory("DODOV2FlashArbitrage");
    const executor = await Executor.deploy(await pool.getAddress());
    const unit = 10n ** 18n;
    await usdt.mint(await pool.getAddress(), 2_000_000n * unit);
    await mid.mint(await buy.getAddress(), 2_000_000n * unit);
    await usdt.mint(await sell.getAddress(), 2_000_000n * unit);
    await executor.setRouter(await buy.getAddress(), true);
    await executor.setRouter(await sell.getAddress(), true);
    return { owner, stranger, usdt, mid, pool, buy, sell, executor, unit };
  }

  async function execute(f, overrides = {}) {
    const amount = 100_000n * f.unit;
    const fee = amount * 5n / 10_000n;
    const now = (await ethers.provider.getBlock("latest")).timestamp;
    const args = [
      await f.usdt.getAddress(), amount, await f.mid.getAddress(),
      await f.buy.getAddress(), await f.sell.getAddress(), fee,
      amount * 102n / 100n, amount * 104n / 100n, 1n, now + 60,
      ...[]
    ];
    const merged = [...args];
    for (const [index, value] of Object.entries(overrides)) merged[Number(index)] = value;
    return f.executor.start(...merged);
  }

  it("uses DODO callback, executes two independent router swaps, repays fee and pays only net profit", async function () {
    const f = await fixture();
    const amount = 100_000n * f.unit;
    const fee = amount * 5n / 10_000n;
    const poolBefore = await f.usdt.balanceOf(await f.pool.getAddress());
    const ownerBefore = await f.usdt.balanceOf(f.owner.address);
    await execute(f);
    const poolAfter = await f.usdt.balanceOf(await f.pool.getAddress());
    const ownerAfter = await f.usdt.balanceOf(f.owner.address);
    expect(poolAfter).to.equal(poolBefore + fee);
    expect(ownerAfter - ownerBefore).to.equal(amount * 102n / 100n * 102n / 100n - amount - fee);
    expect(await f.usdt.allowance(await f.executor.getAddress(), await f.buy.getAddress())).to.equal(0);
    expect(await f.mid.allowance(await f.executor.getAddress(), await f.sell.getAddress())).to.equal(0);
  });

  it("reverts if the supplied lender fee is too low for DODO pool settlement", async function () {
    const f = await fixture();
    const amount = 100_000n * f.unit;
    const now = (await ethers.provider.getBlock("latest")).timestamp;
    await expect(f.executor.start(
      await f.usdt.getAddress(), amount, await f.mid.getAddress(),
      await f.buy.getAddress(), await f.sell.getAddress(), 0,
      amount * 102n / 100n, amount * 104n / 100n, 1n, now + 60
    )).to.be.revertedWith("BASE_NOT_REPAID");
  });

  it("does not let existing executor USDT subsidize a losing trade", async function () {
    const f = await fixture();
    const LossRouter = await ethers.getContractFactory("MockV2Router");
    const losingSell = await LossRouter.deploy(95, 100);
    await f.usdt.mint(await losingSell.getAddress(), 2_000_000n * f.unit);
    await f.executor.setRouter(await losingSell.getAddress(), true);
    const amount = 100_000n * f.unit;
    await f.usdt.mint(await f.executor.getAddress(), 20_000n * f.unit);
    const now = (await ethers.provider.getBlock("latest")).timestamp;
    await expect(f.executor.start(
      await f.usdt.getAddress(), amount, await f.mid.getAddress(),
      await f.buy.getAddress(), await losingSell.getAddress(), amount * 5n / 10_000n,
      0, 0, 1n, now + 60
    )).to.be.reverted;
    expect(await f.usdt.balanceOf(await f.executor.getAddress())).to.equal(20_000n * f.unit);
  });

  it("rejects unapproved routers and non-owner starts", async function () {
    const f = await fixture();
    const now = (await ethers.provider.getBlock("latest")).timestamp;
    await expect(f.executor.connect(f.stranger).start(
      await f.usdt.getAddress(), 1, await f.mid.getAddress(),
      await f.buy.getAddress(), await f.sell.getAddress(), 0, 0, 0, 0, now + 60
    )).to.be.revertedWithCustomError(f.executor, "OnlyOwner");
    await f.executor.setRouter(await f.sell.getAddress(), false);
    await expect(execute(f)).to.be.revertedWithCustomError(f.executor, "BadRoute");
  });

  it("rejects callbacks not originating from the configured DODO pool", async function () {
    const f = await fixture();
    await expect(f.executor.connect(f.stranger).DVMFlashLoanCall(
      await f.executor.getAddress(), 1, 0, "0x"
    )).to.be.revertedWithCustomError(f.executor, "OnlyPool");
  });
});
