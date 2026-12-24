const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("FlashLoanArbitrage (local mocks only)", function () {
  async function deployFixture() {
    const [owner, stranger] = await ethers.getSigners();
    const Token = await ethers.getContractFactory("MockERC20");
    const usdt = await Token.deploy("Mock USDT", "mUSDT", 6);
    const mid = await Token.deploy("Mock BNB proxy", "mBNB", 18);
    const Lender = await ethers.getContractFactory("MockFlashLender");
    const lender = await Lender.deploy(5);
    const Router = await ethers.getContractFactory("MockSwapRouter");
    const buy = await Router.deploy(101, 100);
    const sell = await Router.deploy(100, 100);
    const Executor = await ethers.getContractFactory("FlashLoanArbitrage");
    const executor = await Executor.deploy(await lender.getAddress());
    const unit = 10n ** 6n;
    await usdt.mint(await lender.getAddress(), 2_000_000n * unit);
    await mid.mint(await buy.getAddress(), 2_000_000n * 10n ** 18n);
    await usdt.mint(await sell.getAddress(), 2_000_000n * unit);
    return { owner, stranger, usdt, mid, lender, buy, sell, executor, unit };
  }

  function makeRoute(f, overrides = {}) {
    return {
      tokenMid: f.mid.target,
      routerBuy: f.buy.target,
      routerSell: f.sell.target,
      minMidOut: 101_000n * f.unit,
      minFinalOut: 101_000n * f.unit,
      minProfit: 0,
      ...overrides,
    };
  }

  it("repays principal plus fee and transfers only net profit", async function () {
    const f = await deployFixture();
    const amount = 100_000n * f.unit;
    const ownerBefore = await f.usdt.balanceOf(f.owner.address);
    await f.executor.start(f.usdt.target, amount, makeRoute(f));
    expect(await f.usdt.balanceOf(f.lender.target)).to.equal(2_000_000n * f.unit + amount * 5n / 10_000n);
    expect(await f.usdt.balanceOf(f.owner.address)).to.equal(ownerBefore + amount * 95n / 10_000n);
    expect(await f.usdt.allowance(f.executor.target, f.buy.target)).to.equal(0);
    expect(await f.mid.allowance(f.executor.target, f.sell.target)).to.equal(0);
  });

  it("does not use pre-existing executor funds to subsidize a losing trade", async function () {
    const f = await deployFixture();
    const amount = 100_000n * f.unit;
    await f.usdt.mint(f.executor.target, 10_000n * f.unit);
    const Loss = await ethers.getContractFactory("MockSwapRouter");
    const loss = await Loss.deploy(99, 100);
    await f.mid.mint(loss.target, 2_000_000n * 10n ** 18n);
    await expect(f.executor.start(f.usdt.target, amount, makeRoute(f, {
      routerBuy: loss.target, minMidOut: 0, minFinalOut: 0,
    }))).to.be.reverted;
    expect(await f.usdt.balanceOf(f.executor.target)).to.equal(10_000n * f.unit);
  });

  it("reverts when the route cannot repay principal plus fee", async function () {
    const f = await deployFixture();
    const Loss = await ethers.getContractFactory("MockSwapRouter");
    const loss = await Loss.deploy(99, 100);
    await f.mid.mint(loss.target, 2_000_000n * 10n ** 18n);
    await expect(f.executor.start(f.usdt.target, 100_000n * f.unit, makeRoute(f, {
      routerBuy: loss.target, minMidOut: 0, minFinalOut: 0,
    }))).to.be.reverted;
  });

  it("blocks non-owner initiation", async function () {
    const f = await deployFixture();
    await expect(f.executor.connect(f.stranger).start(f.usdt.target, 1, makeRoute(f)))
      .to.be.revertedWithCustomError(f.executor, "OnlyOwner");
  });

  it("rejects zero amounts and malformed routes", async function () {
    const f = await deployFixture();
    await expect(f.executor.start(f.usdt.target, 0, makeRoute(f)))
      .to.be.revertedWithCustomError(f.executor, "BadRoute");
    await expect(f.executor.start(f.usdt.target, 1, makeRoute(f, { tokenMid: f.usdt.target })))
      .to.be.revertedWithCustomError(f.executor, "BadRoute");
  });

  it("rejects callbacks from anyone except the configured lender", async function () {
    const f = await deployFixture();
    await expect(f.executor.connect(f.stranger).onFlashLoan(
      f.owner.address, f.usdt.target, 1, 0, "0x"
    )).to.be.revertedWithCustomError(f.executor, "OnlyLender");
  });
});
