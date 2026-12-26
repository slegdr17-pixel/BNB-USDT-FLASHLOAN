// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "./interfaces/IERC20.sol";
import "./interfaces/IDODOV2Pool.sol";
import "./interfaces/IV2Router.sol";

/// @notice Two-DEX USDT flash-arbitrage executor using a DODO V2 pool.
/// @dev Requires a verified BNB Chain DODO pool, allowlisted V2-compatible routers,
///      and a conservative lender fee quote. Not audited; do not deploy with funds.
contract DODOV2FlashArbitrage is IDODOV2Callee {
    address public immutable owner;
    address public immutable pool;
    address public immutable baseToken;
    address public immutable quoteToken;
    bool private entered;
    bool private active;
    mapping(address => bool) public approvedRouter;

    struct Execution {
        address loanToken;
        address midToken;
        address buyRouter;
        address sellRouter;
        uint256 amount;
        uint256 lenderFee;
        uint256 minMidOut;
        uint256 minFinalOut;
        uint256 minProfit;
        uint256 deadline;
    }

    Execution private current;

    error OnlyOwner();
    error OnlyPool();
    error BadRoute();
    error BadCallback();
    error NotProfitable();
    error TransferFailed();
    error ReentrantCall();
    error RouterNotApproved();

    event RouterApprovalChanged(address indexed router, bool approved);
    event ArbitrageExecuted(
        address indexed loanToken,
        address indexed midToken,
        uint256 amount,
        uint256 lenderFee,
        uint256 profit
    );

    modifier onlyOwner() {
        if (msg.sender != owner) revert OnlyOwner();
        _;
    }

    constructor(address dodoPool) {
        if (dodoPool == address(0)) revert BadRoute();
        owner = msg.sender;
        pool = dodoPool;
        baseToken = IDODOV2Pool(dodoPool)._BASE_TOKEN_();
        quoteToken = IDODOV2Pool(dodoPool)._QUOTE_TOKEN_();
        if (baseToken == address(0) || quoteToken == address(0) || baseToken == quoteToken) revert BadRoute();
    }

    function setRouter(address router, bool approved) external onlyOwner {
        if (router == address(0)) revert BadRoute();
        approvedRouter[router] = approved;
        emit RouterApprovalChanged(router, approved);
    }

    /// @param lenderFee Conservative fee estimate in loan-token base units.
    ///        DODO validates pool repayment after callback; an underestimated fee reverts.
    function start(
        address loanToken,
        uint256 amount,
        address midToken,
        address buyRouter,
        address sellRouter,
        uint256 lenderFee,
        uint256 minMidOut,
        uint256 minFinalOut,
        uint256 minProfit,
        uint256 deadline
    ) external onlyOwner {
        if (entered || active) revert ReentrantCall();
        if (
            amount == 0 || midToken == address(0) || midToken == loanToken ||
            (loanToken != baseToken && loanToken != quoteToken) ||
            buyRouter == address(0) || sellRouter == address(0) || buyRouter == sellRouter ||
            !approvedRouter[buyRouter] || !approvedRouter[sellRouter] ||
            deadline <= block.timestamp || deadline > block.timestamp + 120
        ) revert BadRoute();

        current = Execution({
            loanToken: loanToken,
            midToken: midToken,
            buyRouter: buyRouter,
            sellRouter: sellRouter,
            amount: amount,
            lenderFee: lenderFee,
            minMidOut: minMidOut,
            minFinalOut: minFinalOut,
            minProfit: minProfit,
            deadline: deadline
        });
        active = true;
        entered = true;

        uint256 baseAmount = loanToken == baseToken ? amount : 0;
        uint256 quoteAmount = loanToken == quoteToken ? amount : 0;
        IDODOV2Pool(pool).flashLoan(baseAmount, quoteAmount, address(this), abi.encode(amount, loanToken));

        // DODO returns only after its own pool-balance/fee validation succeeds.
        active = false;
        entered = false;
        delete current;
    }

    function DVMFlashLoanCall(address sender, uint256 baseAmount, uint256 quoteAmount, bytes calldata data) external override {
        _handleCallback(sender, baseAmount, quoteAmount, data);
    }

    function DPPFlashLoanCall(address sender, uint256 baseAmount, uint256 quoteAmount, bytes calldata data) external override {
        _handleCallback(sender, baseAmount, quoteAmount, data);
    }

    function DSPFlashLoanCall(address sender, uint256 baseAmount, uint256 quoteAmount, bytes calldata data) external override {
        _handleCallback(sender, baseAmount, quoteAmount, data);
    }

    function _handleCallback(address sender, uint256 baseAmount, uint256 quoteAmount, bytes calldata data) private {
        if (msg.sender != pool) revert OnlyPool();
        if (!active || !entered || sender != address(this)) revert BadCallback();

        (uint256 callbackAmount, address callbackToken) = abi.decode(data, (uint256, address));
        uint256 borrowed = baseAmount + quoteAmount;
        if (callbackAmount != current.amount || callbackToken != current.loanToken || borrowed != current.amount) {
            revert BadCallback();
        }
        if (
            (current.loanToken == baseToken && (baseAmount != current.amount || quoteAmount != 0)) ||
            (current.loanToken == quoteToken && (quoteAmount != current.amount || baseAmount != 0))
        ) revert BadCallback();

        uint256 balanceAfterLoan = IERC20(current.loanToken).balanceOf(address(this));
        if (balanceAfterLoan < current.amount) revert NotProfitable();
        uint256 baseline = balanceAfterLoan - current.amount;

        address[] memory buyPath = new address[](2);
        buyPath[0] = current.loanToken;
        buyPath[1] = current.midToken;
        _approve(current.loanToken, current.buyRouter, current.amount);
        uint256[] memory buyAmounts = IV2Router(current.buyRouter).swapExactTokensForTokens(
            current.amount, current.minMidOut, buyPath, address(this), current.deadline
        );
        _approve(current.loanToken, current.buyRouter, 0);
        if (buyAmounts.length != 2 || buyAmounts[0] != current.amount) revert BadRoute();

        address[] memory sellPath = new address[](2);
        sellPath[0] = current.midToken;
        sellPath[1] = current.loanToken;
        _approve(current.midToken, current.sellRouter, buyAmounts[1]);
        uint256[] memory sellAmounts = IV2Router(current.sellRouter).swapExactTokensForTokens(
            buyAmounts[1], current.minFinalOut, sellPath, address(this), current.deadline
        );
        _approve(current.midToken, current.sellRouter, 0);
        if (sellAmounts.length != 2 || sellAmounts[0] != buyAmounts[1]) revert BadRoute();

        uint256 repayment = current.amount + current.lenderFee;
        uint256 finalBalance = IERC20(current.loanToken).balanceOf(address(this));
        if (finalBalance < baseline + repayment + current.minProfit) revert NotProfitable();

        uint256 profit = finalBalance - baseline - repayment;
        _safeTransfer(current.loanToken, pool, repayment);
        if (profit != 0) _safeTransfer(current.loanToken, owner, profit);
        emit ArbitrageExecuted(current.loanToken, current.midToken, current.amount, current.lenderFee, profit);
    }

    function _approve(address token, address spender, uint256 amount) private {
        _callOptionalReturn(token, abi.encodeWithSelector(IERC20.approve.selector, spender, 0));
        if (amount != 0) _callOptionalReturn(token, abi.encodeWithSelector(IERC20.approve.selector, spender, amount));
    }

    function _safeTransfer(address token, address to, uint256 amount) private {
        _callOptionalReturn(token, abi.encodeWithSelector(IERC20.transfer.selector, to, amount));
    }

    function _callOptionalReturn(address token, bytes memory callData) private {
        (bool success, bytes memory result) = token.call(callData);
        if (!success || (result.length != 0 && !abi.decode(result, (bool)))) revert TransferFailed();
    }
}
