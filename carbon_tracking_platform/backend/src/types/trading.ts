/**
 * 交易相关类型定义
 */

export interface TradeOrder {
  id: number;
  sellerId: number;
  buyerId?: number;
  amount: number;
  price: number;
  totalValue: number;
  status: OrderStatus;
  blockchainOrderId?: number;
  blockchainTxHash?: string;
  createdAt: Date;
  completedAt?: Date;
  cancelledAt?: Date;
}

export enum OrderStatus {
  PENDING = 'pending',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled'
}

export interface CreateOrderRequest {
  amount: number;
  price: number;
}

export interface ExecuteOrderRequest {
  orderId: number;
}

export interface TradingStats {
  totalVolume: number;
  totalTransactions: number;
  activeOrders: number;
  averagePrice: number;
  lastPrice: number;
}

export interface MarketData {
  currentPrice: number;
  priceChange24h: number;
  volume24h: number;
  marketCap: number;
  circulatingSupply: number;
}

export interface PriceHistory {
  timestamp: Date;
  price: number;
  volume: number;
}

export interface OrderBook {
  bids: OrderBookEntry[];
  asks: OrderBookEntry[];
}

export interface OrderBookEntry {
  price: number;
  amount: number;
  total: number;
}