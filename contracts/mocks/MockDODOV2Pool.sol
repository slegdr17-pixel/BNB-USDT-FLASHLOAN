// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "../interfaces/IERC20.sol";
import "../interfaces/IDODOV2Pool.sol";

contract MockDODOV2Pool is IDODOV2Pool {
    address public immutable override _BASE_TOKEN_;
    address public immutable override _QUOTE_TOKEN_;
    uint256 public immutable feeBps;

    constructor(address base, address quote, uint256 feeBps_) {
        _BASE_TOKEN_ = base;
        _QUOTE_TOKEN_ = quote;
        feeBps = feeBps_;
    }

    function flashLoan(uint256 baseAmount, uint256 quoteAmount, address assetTo, bytes calldata data) external override {
        uint256 baseBefore = IERC20(_BASE_TOKEN_).balanceOf(address(this));
        uint256 quoteBefore = IERC20(_QUOTE_TOKEN_).balanceOf(address(this));
        if (baseAmount != 0) require(IERC20(_BASE_TOKEN_).transfer(assetTo, baseAmount), "BASE_SEND_FAILED");
        if (quoteAmount != 0) require(IERC20(_QUOTE_TOKEN_).transfer(assetTo, quoteAmount), "QUOTE_SEND_FAILED");

        if (baseAmount != 0) {
            IDODOV2Callee(assetTo).DVMFlashLoanCall(msg.sender, baseAmount, quoteAmount, data);
        } else {
            IDODOV2Callee(assetTo).DPPFlashLoanCall(msg.sender, baseAmount, quoteAmount, data);
        }

        uint256 baseRequired = baseBefore + baseAmount + (baseAmount * feeBps / 10_000);
        uint256 quoteRequired = quoteBefore + quoteAmount + (quoteAmount * feeBps / 10_000);
        require(IERC20(_BASE_TOKEN_).balanceOf(address(this)) >= baseRequired, "BASE_NOT_REPAID");
        require(IERC20(_QUOTE_TOKEN_).balanceOf(address(this)) >= quoteRequired, "QUOTE_NOT_REPAID");
    }
}
