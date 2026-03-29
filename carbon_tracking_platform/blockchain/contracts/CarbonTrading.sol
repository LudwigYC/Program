// SPDX-License-Identifier: MIT
pragma solidity ^0.8.0;

import "./CarbonToken.sol";

/**
 * @title 碳交易合约
 * @dev 管理碳积分的买卖挂单、交易匹配和结算
 */
contract CarbonTrading {
    CarbonToken public carbonToken;
    address public owner;
    
    // 交易状态枚举
    enum OrderStatus { Pending, Completed, Cancelled }
    
    // 交易订单结构
    struct TradeOrder {
        uint256 id;
        address seller;
        address buyer;
        uint256 amount;
        uint256 price;
        uint256 totalValue;
        OrderStatus status;
        uint256 createdAt;
        uint256 completedAt;
    }
    
    // 交易对结构
    struct TradingPair {
        uint256 totalVolume;
        uint256 totalTransactions;
        uint256 lastPrice;
    }
    
    uint256 public orderCounter;
    uint256 public tradingFeeRate = 10; // 0.1% 交易手续费
    address public feeRecipient;
    
    mapping(uint256 => TradeOrder) public orders;
    mapping(address => uint256[]) public userOrders;
    mapping(string => TradingPair) public tradingPairs;
    
    // 事件定义
    event OrderCreated(
        uint256 indexed orderId,
        address indexed seller,
        uint256 amount,
        uint256 price,
        uint256 totalValue,
        uint256 timestamp
    );
    
    event OrderCompleted(
        uint256 indexed orderId,
        address indexed seller,
        address indexed buyer,
        uint256 amount,
        uint256 price,
        uint256 totalValue,
        uint256 fee,
        uint256 timestamp
    );
    
    event OrderCancelled(uint256 indexed orderId, address indexed seller, uint256 timestamp);
    event TradingFeeUpdated(uint256 oldFeeRate, uint256 newFeeRate);
    event FeeRecipientUpdated(address oldRecipient, address newRecipient);
    
    modifier onlyOwner() {
        require(msg.sender == owner, "CarbonTrading: caller is not owner");
        _;
    }
    
    modifier validOrder(uint256 orderId) {
        require(orderId > 0 && orderId <= orderCounter, "CarbonTrading: invalid order ID");
        _;
    }
    
    constructor(address _carbonToken) {
        owner = msg.sender;
        carbonToken = CarbonToken(_carbonToken);
        feeRecipient = msg.sender;
        orderCounter = 0;
    }
    
    /**
     * @dev 创建卖出订单
     */
    function createSellOrder(uint256 amount, uint256 price) external returns (uint256) {
        require(amount > 0, "CarbonTrading: amount must be greater than zero");
        require(price > 0, "CarbonTrading: price must be greater than zero");
        
        // 检查卖家是否有足够的碳积分
        uint256 sellerBalance = carbonToken.balanceOf(msg.sender);
        require(sellerBalance >= amount, "CarbonTrading: insufficient carbon tokens");
        
        // 锁定卖家的碳积分
        carbonToken.transferFrom(msg.sender, address(this), amount);
        
        orderCounter++;
        uint256 totalValue = amount * price;
        
        TradeOrder memory newOrder = TradeOrder({
            id: orderCounter,
            seller: msg.sender,
            buyer: address(0),
            amount: amount,
            price: price,
            totalValue: totalValue,
            status: OrderStatus.Pending,
            createdAt: block.timestamp,
            completedAt: 0
        });
        
        orders[orderCounter] = newOrder;
        userOrders[msg.sender].push(orderCounter);
        
        // 更新交易对统计
        _updateTradingPair("CTK/USD", price, amount);
        
        emit OrderCreated(orderCounter, msg.sender, amount, price, totalValue, block.timestamp);
        return orderCounter;
    }
    
    /**
     * @dev 购买订单
     */
    function buyOrder(uint256 orderId) external payable validOrder(orderId) {
        TradeOrder storage order = orders[orderId];
        
        require(order.status == OrderStatus.Pending, "CarbonTrading: order is not active");
        require(msg.sender != order.seller, "CarbonTrading: cannot buy your own order");
        require(msg.value >= order.totalValue, "CarbonTrading: insufficient payment");
        
        // 计算交易手续费
        uint256 fee = (order.totalValue * tradingFeeRate) / 10000;
        uint256 sellerAmount = order.totalValue - fee;
        
        // 更新订单状态
        order.buyer = msg.sender;
        order.status = OrderStatus.Completed;
        order.completedAt = block.timestamp;
        
        // 转移碳积分给买家
        carbonToken.transfer(msg.sender, order.amount);
        
        // 转移ETH给卖家
        payable(order.seller).transfer(sellerAmount);
        
        // 收取手续费
        if (fee > 0) {
            payable(feeRecipient).transfer(fee);
        }
        
        // 更新交易对统计
        _updateTradingPair("CTK/USD", order.price, order.amount);
        
        emit OrderCompleted(
            orderId,
            order.seller,
            msg.sender,
            order.amount,
            order.price,
            order.totalValue,
            fee,
            block.timestamp
        );
        
        // 退还多余的ETH
        if (msg.value > order.totalValue) {
            payable(msg.sender).transfer(msg.value - order.totalValue);
        }
    }
    
    /**
     * @dev 取消订单
     */
    function cancelOrder(uint256 orderId) external validOrder(orderId) {
        TradeOrder storage order = orders[orderId];
        
        require(order.status == OrderStatus.Pending, "CarbonTrading: order is not active");
        require(msg.sender == order.seller, "CarbonTrading: only seller can cancel order");
        
        // 退还锁定的碳积分
        carbonToken.transfer(order.seller, order.amount);
        
        order.status = OrderStatus.Cancelled;
        order.completedAt = block.timestamp;
        
        emit OrderCancelled(orderId, order.seller, block.timestamp);
    }
    
    /**
     * @dev 获取用户所有订单
     */
    function getUserOrders(address user) external view returns (uint256[] memory) {
        return userOrders[user];
    }
    
    /**
     * @dev 获取订单详情
     */
    function getOrder(uint256 orderId) external view validOrder(orderId) returns (TradeOrder memory) {
        return orders[orderId];
    }
    
    /**
     * @dev 获取活跃订单列表
     */
    function getActiveOrders() external view returns (TradeOrder[] memory) {
        uint256 activeCount = 0;
        
        // 统计活跃订单数量
        for (uint256 i = 1; i <= orderCounter; i++) {
            if (orders[i].status == OrderStatus.Pending) {
                activeCount++;
            }
        }
        
        // 填充活跃订单数组
        TradeOrder[] memory activeOrders = new TradeOrder[](activeCount);
        uint256 index = 0;
        
        for (uint256 i = 1; i <= orderCounter; i++) {
            if (orders[i].status == OrderStatus.Pending) {
                activeOrders[index] = orders[i];
                index++;
            }
        }
        
        return activeOrders;
    }
    
    /**
     * @dev 内部更新交易对统计
     */
    function _updateTradingPair(string memory pair, uint256 price, uint256 volume) internal {
        TradingPair storage tradingPair = tradingPairs[pair];
        tradingPair.totalVolume += volume;
        tradingPair.totalTransactions += 1;
        tradingPair.lastPrice = price;
    }
    
    /**
     * @dev 设置交易手续费率
     */
    function setTradingFeeRate(uint256 newFeeRate) external onlyOwner {
        require(newFeeRate <= 1000, "CarbonTrading: fee rate too high"); // 最大10%
        
        emit TradingFeeUpdated(tradingFeeRate, newFeeRate);
        tradingFeeRate = newFeeRate;
    }
    
    /**
     * @dev 设置手续费接收地址
     */
    function setFeeRecipient(address newRecipient) external onlyOwner {
        require(newRecipient != address(0), "CarbonTrading: recipient is zero address");
        
        emit FeeRecipientUpdated(feeRecipient, newRecipient);
        feeRecipient = newRecipient;
    }
    
    /**
     * @dev 获取交易对信息
     */
    function getTradingPair(string memory pair) external view returns (TradingPair memory) {
        return tradingPairs[pair];
    }
    
    /**
     * @dev 转移合约所有权
     */
    function transferOwnership(address newOwner) external onlyOwner {
        require(newOwner != address(0), "CarbonTrading: new owner is zero address");
        owner = newOwner;
    }
}