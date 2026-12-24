// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "./interfaces/IERC20.sol";
import "./interfaces/IFlashLoanReceiver.sol";

/// @notice Educational two-router flash-loan executor for local mock testing.
/// @dev Not production-ready. Use audited token helpers and reviewed protocol adapters before deployment.
contract FlashLoanArbitrage is IFlashLoanReceiver {
    address public immutable lender;
    address public immutable owner;
    bool private entered;

    error OnlyOwner();
    error OnlyLender();
    error ReentrantCall();
    error BadRoute();
    error NotProfitable();
    error TokenTransferFailed();

    event ArbitrageCompleted(address indexed token, uint256 borrowed, uint256 fee, uint256 profit);

    struct Route {
        address tokenMid;
        address routerBuy;
        address routerSell;
        uint256 minMidOut;
        uint256 minFinalOut;
        uint256 minProfit;
    }

    constructor(address lender_) {
        if (lender_ == address(0)) revert BadRoute();
        lender = lender_;
        owner = msg.sender;
    }

    function start(address token, uint256 amount, Route calldata route) external {
        if (msg.sender != owner) revert OnlyOwner();
        if (entered) revert ReentrantCall();
        if (
            token == address(0) || amount == 0 || route.tokenMid == address(0) ||
            route.tokenMid == token || route.routerBuy == address(0) ||
            route.routerSell == address(0) || route.routerBuy == route.routerSell
        ) revert BadRoute();

        IFlashLender(lender).flashLoan(address(this), token, amount, abi.encode(route));
    }

    function onFlashLoan(
        address initiator,
        address token,
        uint256 amount,
        uint256 fee,
        bytes calldata data
    ) external override returns (bool) {
        if (msg.sender != lender || initiator != address(this)) revert OnlyLender();
        if (entered) revert ReentrantCall();
        entered = true;

        // Existing token balances must never subsidize an unprofitable trade.
        uint256 balanceAfterLoan = IERC20(token).balanceOf(address(this));
        if (balanceAfterLoan < amount) revert NotProfitable();
        uint256 startingBalance = balanceAfterLoan - amount;

        Route memory route = abi.decode(data, (Route));
        _approve(token, route.routerBuy, amount);
        uint256 midOut = IMockSwapRouter(route.routerBuy).swapExactTokensForTokens(
            token, route.tokenMid, amount, route.minMidOut, address(this)
        );
        _approve(token, route.routerBuy, 0);

        _approve(route.tokenMid, route.routerSell, midOut);
        IMockSwapRouter(route.routerSell).swapExactTokensForTokens(
            route.tokenMid, token, midOut, route.minFinalOut, address(this)
        );
        _approve(route.tokenMid, route.routerSell, 0);

        uint256 repayment = amount + fee;
        uint256 finalBalance = IERC20(token).balanceOf(address(this));
        if (finalBalance < startingBalance || finalBalance - startingBalance < repayment) {
            revert NotProfitable();
        }
        uint256 profit = finalBalance - startingBalance - repayment;
        if (profit < route.minProfit) revert NotProfitable();

        _safeTransfer(token, lender, repayment);
        if (profit != 0) _safeTransfer(token, owner, profit);

        entered = false;
        emit ArbitrageCompleted(token, amount, fee, profit);
        return true;
    }

    function _approve(address token, address spender, uint256 amount) private {
        require(IERC20(token).approve(spender, 0), "APPROVE_RESET_FAILED");
        if (amount != 0) require(IERC20(token).approve(spender, amount), "APPROVE_FAILED");
    }

    function _safeTransfer(address token, address to, uint256 amount) private {
        if (!IERC20(token).transfer(to, amount)) revert TokenTransferFailed();
    }
}
