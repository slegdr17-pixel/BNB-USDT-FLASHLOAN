// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "../interfaces/IERC20.sol";
import "../interfaces/IV2Router.sol";

contract MockV2Router is IV2Router {
    uint256 public immutable numerator;
    uint256 public immutable denominator;

    constructor(uint256 numerator_, uint256 denominator_) {
        numerator = numerator_;
        denominator = denominator_;
    }

    function swapExactTokensForTokens(
        uint256 amountIn,
        uint256 amountOutMin,
        address[] calldata path,
        address to,
        uint256 deadline
    ) external override returns (uint256[] memory amounts) {
        require(block.timestamp <= deadline, "EXPIRED");
        require(path.length == 2 && numerator != 0 && denominator != 0, "BAD_PATH");
        uint256 amountOut = amountIn * numerator / denominator;
        require(amountOut >= amountOutMin, "INSUFFICIENT_OUTPUT");
        require(IERC20(path[0]).transferFrom(msg.sender, address(this), amountIn), "INPUT_FAILED");
        require(IERC20(path[1]).transfer(to, amountOut), "OUTPUT_FAILED");
        amounts = new uint256[](2);
        amounts[0] = amountIn;
        amounts[1] = amountOut;
    }
}
