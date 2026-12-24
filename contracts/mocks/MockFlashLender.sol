// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;
import "../interfaces/IERC20.sol";import "../interfaces/IFlashLoanReceiver.sol";
/// @notice Local test lender only; not a production protocol.
contract MockFlashLender is IFlashLender{uint256 public immutable feeBps;constructor(uint256 f){require(f<=1000,"FEE_TOO_HIGH");feeBps=f;}function flashLoan(address r,address t,uint256 a,bytes calldata d)external override{uint256 b=IERC20(t).balanceOf(address(this));require(b>=a,"INSUFFICIENT_LIQUIDITY");uint256 fee=a*feeBps/10000;require(IERC20(t).transfer(r,a),"TRANSFER_OUT_FAILED");require(IFlashLoanReceiver(r).onFlashLoan(msg.sender,t,a,fee,d),"CALLBACK_FAILED");require(IERC20(t).balanceOf(address(this))>=b+fee,"NOT_REPAID");}}
