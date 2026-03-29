/**
 * 碳交易平台区块链SDK主入口
 * 提供统一的API接口调用区块链服务
 */

import { getFiscoBcosService } from './fiscoBcosService.js';
import { getContractService } from './contractService.js';
import { createLogger } from './utils/logger.js';

const logger = createLogger('CarbonTradeSDK');

/**
 * 碳交易平台区块链SDK主类
 */
class CarbonTradeSDK {
  constructor() {
    this.fiscoService = null;
    this.contractService = null;
    this.isInitialized = false;
    this.initializationPromise = null;
  }

  /**
   * 初始化SDK
   */
  async init() {
    // 防止重复初始化
    if (this.initializationPromise) {
      return this.initializationPromise;
    }

    this.initializationPromise = (async () => {
      try {
        logger.info(' 初始化碳交易平台区块链SDK...');
        
        // 初始化FISCO BCOS服务
        this.fiscoService = getFiscoBcosService();
        await this.fiscoService.init();
        
        // 初始化合约服务
        this.contractService = getContractService();
        await this.contractService.init();
        
        this.isInitialized = true;
        logger.info(' 碳交易平台区块链SDK初始化完成');
        
        // 打印初始化状态
        const status = this.getStatus();
        logger.info(' SDK状态:', status);
        
        return this;
      } catch (error) {
        logger.error(' SDK初始化失败:', error);
        this.isInitialized = false;
        this.initializationPromise = null;
        throw error;
      }
    })();

    return this.initializationPromise;
  }

  /**
   * 确保SDK已初始化
   */
  async ensureInitialized() {
    if (!this.isInitialized) {
      await this.init();
    }
  }

  // ==================== 区块链基础方法 ====================

  /**
   * 获取区块链信息
   */
  async getBlockchainInfo() {
    await this.ensureInitialized();
    return await this.fiscoService.getBlockchainInfo();
  }

  /**
   * 获取账户余额
   */
  async getBalance(address) {
    await this.ensureInitialized();
    return await this.fiscoService.getBalance(address);
  }

  /**
   * 创建新账户
   */
  async createAccount(name, password) {
    await this.ensureInitialized();
    return await this.fiscoService.createAccount(name, password);
  }

  // ==================== 碳代币方法 ====================

  /**
   * 获取碳代币余额
   */
  async getCarbonTokenBalance(accountAddress) {
    await this.ensureInitialized();
    return await this.contractService.getCarbonTokenBalance(accountAddress);
  }

  /**
   * 获取碳代币信息
   */
  async getCarbonTokenInfo() {
    await this.ensureInitialized();
    return await this.contractService.getCarbonTokenInfo();
  }

  /**
   * 转移碳代币
   */
  async transferCarbonToken(to, amount, accountName = 'default') {
    await this.ensureInitialized();
    return await this.contractService.transferCarbonToken(to, amount, accountName);
  }

  /**
   * 授权碳代币
   */
  async approveCarbonToken(spender, amount, accountName = 'default') {
    await this.ensureInitialized();
    return await this.contractService.approveCarbonToken(spender, amount, accountName);
  }

  // ==================== 碳交易方法 ====================

  /**
   * 创建卖出订单
   */
  async createSellOrder(amount, price, accountName = 'default') {
    await this.ensureInitialized();
    return await this.contractService.createSellOrder(amount, price, accountName);
  }

  /**
   * 购买订单
   */
  async buyOrder(orderId, value, accountName = 'default') {
    await this.ensureInitialized();
    return await this.contractService.buyOrder(orderId, value, accountName);
  }

  /**
   * 取消订单
   */
  async cancelOrder(orderId, accountName = 'default') {
    await this.ensureInitialized();
    return await this.contractService.cancelOrder(orderId, accountName);
  }

  /**
   * 获取订单详情
   */
  async getOrder(orderId) {
    await this.ensureInitialized();
    return await this.contractService.getOrder(orderId);
  }

  /**
   * 获取活跃订单列表
   */
  async getActiveOrders() {
    await this.ensureInitialized();
    return await this.contractService.getActiveOrders();
  }

  /**
   * 获取用户订单列表
   */
  async getUserOrders(userAddress) {
    await this.ensureInitialized();
    return await this.contractService.getUserOrders(userAddress);
  }

  /**
   * 获取交易对信息
   */
  async getTradingPair(pair = 'CTK/USD') {
    await this.ensureInitialized();
    return await this.contractService.getTradingPair(pair);
  }

  // ==================== 碳足迹方法 ====================

  /**
   * 记录碳足迹
   */
  async recordFootprint(emissionType, amount, description, location, accountName = 'default') {
    await this.ensureInitialized();
    return await this.contractService.recordFootprint(
      emissionType, amount, description, location, accountName
    );
  }

  /**
   * 验证碳足迹记录
   */
  async verifyFootprint(recordId, accountName = 'default') {
    await this.ensureInitialized();
    return await this.contractService.verifyFootprint(recordId, accountName);
  }

  /**
   * 获取碳足迹记录
   */
  async getFootprintRecord(recordId) {
    await this.ensureInitialized();
    return await this.contractService.getFootprintRecord(recordId);
  }

  /**
   * 获取实体碳足迹汇总
   */
  async getEntityFootprintSummary(entityAddress) {
    await this.ensureInitialized();
    return await this.contractService.getEntityFootprintSummary(entityAddress);
  }

  /**
   * 获取实体碳足迹记录列表
   */
  async getEntityFootprintRecords(entityAddress) {
    await this.ensureInitialized();
    return await this.contractService.getEntityFootprintRecords(entityAddress);
  }

  /**
   * 计算碳足迹评级
   */
  async calculateCarbonRating(entityAddress) {
    await this.ensureInitialized();
    return await this.contractService.calculateCarbonRating(entityAddress);
  }

  /**
   * 检查是否为验证人
   */
  async isVerifier(address) {
    await this.ensureInitialized();
    return await this.contractService.isVerifier(address);
  }

  // ==================== 工具方法 ====================

  /**
   * 获取SDK状态
   */
  getStatus() {
    const blockchainStatus = this.fiscoService ? this.fiscoService.getStatus() : { isConnected: false };
    const contractStatus = this.contractService ? this.contractService.getStatus() : { loadedContracts: [] };
    
    return {
      sdk: {
        isInitialized: this.isInitialized,
        version: '1.0.0'
      },
      blockchain: blockchainStatus,
      contracts: contractStatus
    };
  }

  /**
   * 健康检查
   */
  async healthCheck() {
    try {
      await this.ensureInitialized();
      
      const blockchainInfo = await this.getBlockchainInfo();
      const status = this.getStatus();
      
      return {
        status: 'healthy',
        blockchain: {
          connected: status.blockchain.isConnected,
          blockNumber: blockchainInfo.blockNumber,
          peers: blockchainInfo.peerCount
        },
        contracts: {
          loaded: status.contracts.loadedContracts.length,
          list: status.contracts.loadedContracts
        },
        timestamp: new Date().toISOString()
      };
    } catch (error) {
      return {
        status: 'unhealthy',
        error: error.message,
        timestamp: new Date().toISOString()
      };
    }
  }

  /**
   * 销毁SDK实例
   */
  async destroy() {
    logger.info('正在关闭碳交易平台区块链SDK...');
    
    this.fiscoService = null;
    this.contractService = null;
    this.isInitialized = false;
    this.initializationPromise = null;
    
    logger.info('碳交易平台区块链SDK已关闭');
  }
}

// 创建单例实例
const sdkInstance = new CarbonTradeSDK();

// 导出单例和类
export { 
  CarbonTradeSDK,
  getFiscoBcosService,
  getContractService,
  createLogger
};

// 默认导出单例实例
export default sdkInstance;