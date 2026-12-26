// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @notice Uniswap-V2-compatible exact-input router interface.
interface IV2Router {
    function swapExactTokensForTokens(
        uint256 amountIn,
        uint256 amountOutMin,
        address[] calldata path,
        address to,
        uint256 deadline
    ) external returns (uint256[] memory amounts);
}
