// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;
import "../interfaces/IERC20.sol";import "../interfaces/IFlashLoanReceiver.sol";
/// @notice Deterministic ratio simulator; not a live DEX.
contract MockSwapRouter is IMockSwapRouter{uint256 public immutable numerator;uint256 public immutable denominator;constructor(uint256 n,uint256 d){require(n>0&&d>0,"BAD_RATE");numerator=n;denominator=d;}function swapExactTokensForTokens(address a,address b,uint256 x,uint256 minOut,address to)external override returns(uint256 out){out=x*numerator/denominator;require(out>=minOut,"SLIPPAGE");require(IERC20(a).transferFrom(msg.sender,address(this),x),"INPUT_TRANSFER_FAILED");require(IERC20(b).transfer(to,out),"OUTPUT_LIQUIDITY");}}
