// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "./interfaces/IDODOV2Pool.sol";

interface IERC20Probe {
    function transfer(address to, uint256 amount) external returns (bool);
}

/// @notice Fork-only probe: borrows from one DODO V2 pool and returns principal.
/// @dev This does not trade or seek profit. Use only on a local Hardhat BSC fork.
contract DODOV2FlashLoanProbe is IDODOV2Callee {
    address public immutable pool;
    address public immutable baseToken;
    address public immutable quoteToken;
    bool private active;

    error OnlyPool();
    error BadCallback();
    error TokenTransferFailed();
    error ProbeAlreadyActive();

    event ProbeCallback(address indexed pool, uint256 baseAmount, uint256 quoteAmount);

    constructor(address dodoPool) {
        require(dodoPool != address(0), "ZERO_POOL");
        pool = dodoPool;
        baseToken = IDODOV2Pool(dodoPool)._BASE_TOKEN_();
        quoteToken = IDODOV2Pool(dodoPool)._QUOTE_TOKEN_();
    }

    function borrowBase(uint256 amount) external {
        if (active) revert ProbeAlreadyActive();
        require(amount != 0, "ZERO_AMOUNT");
        active = true;
        IDODOV2Pool(pool).flashLoan(amount, 0, address(this), abi.encode(msg.sender));
        active = false;
    }

    function borrowQuote(uint256 amount) external {
        if (active) revert ProbeAlreadyActive();
        require(amount != 0, "ZERO_AMOUNT");
        active = true;
        IDODOV2Pool(pool).flashLoan(0, amount, address(this), abi.encode(msg.sender));
        active = false;
    }

    function DVMFlashLoanCall(address sender, uint256 baseAmount, uint256 quoteAmount, bytes calldata) external override {
        _repay(sender, baseAmount, quoteAmount);
    }

    function DPPFlashLoanCall(address sender, uint256 baseAmount, uint256 quoteAmount, bytes calldata) external override {
        _repay(sender, baseAmount, quoteAmount);
    }

    function DSPFlashLoanCall(address sender, uint256 baseAmount, uint256 quoteAmount, bytes calldata) external override {
        _repay(sender, baseAmount, quoteAmount);
    }

    function _repay(address sender, uint256 baseAmount, uint256 quoteAmount) private {
        if (msg.sender != pool) revert OnlyPool();
        if (!active || sender != address(this) || (baseAmount == 0 && quoteAmount == 0)) revert BadCallback();

        if (baseAmount != 0 && !IERC20Probe(baseToken).transfer(pool, baseAmount)) revert TokenTransferFailed();
        if (quoteAmount != 0 && !IERC20Probe(quoteToken).transfer(pool, quoteAmount)) revert TokenTransferFailed();

        emit ProbeCallback(pool, baseAmount, quoteAmount);
    }
}
