// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;
interface IFlashLoanReceiver{function onFlashLoan(address,address,uint256,uint256,bytes calldata) external returns(bool);}
interface IFlashLender{function flashLoan(address,address,uint256,bytes calldata) external;}
interface IMockSwapRouter{function swapExactTokensForTokens(address,address,uint256,uint256,address) external returns(uint256);}
