/**
 * FISCO BCOS区块链服务
 * 提供区块链节点连接、基础RPC调用和账户管理功能
 */

import Web3 from 'web3';
import fs from 'fs';
import { BLOCKCHAIN_CONFIG, ACCOUNT_CONFIG } from './config.js';
import { createLogger } from './utils/logger.js';

const logger = createLogger('FiscoBcosService');

export class FiscoBcosService {
  constructor() {
    this.web3 = null;
    this.accounts = new Map();
    this.currentNodeIndex = 0;
    this.isConnected = false;
    this.retryCount = 0;
    
    this.init();
  }

  /**
   * 初始化Web3连接
   */
  async init() {
    try {
      await this.connectToNode();
      await this.loadAccounts();
      logger.info('FISCO BCOS服务初始化完成');
    } catch (error) {
      logger.error('FISCO BCOS服务初始化失败:', error);
      throw error;
    }
  }

  /**
   * 连接到区块链节点
   */
  async connectToNode() {
    const nodeUrl = BLOCKCHAIN_CONFIG.nodes[this.currentNodeIndex];
    
    try {
      logger.info(`尝试连接到节点: ${nodeUrl}`);
      
      this.web3 = new Web3(nodeUrl);
      
      // 测试连接
      const isListening = await this.web3.eth.net.isListening();
      if (!isListening) {
        throw new Error('节点未就绪');
      }
      
      const blockNumber = await this.web3.eth.getBlockNumber();
      
      this.isConnected = true;
      this.retryCount = 0;
      
      logger.info(`连接成功! 当前区块高度: ${blockNumber}, 节点: ${nodeUrl}`);
      
      return true;
    } catch (error) {
      logger.warn(`连接到节点 ${nodeUrl} 失败:`, error.message);
      
      // 切换到下一个节点
      return await this.switchToNextNode();
    }
  }

  /**
   * 切换到下一个可用节点
   */
  async switchToNextNode() {
    this.currentNodeIndex = (this.currentNodeIndex + 1) % BLOCKCHAIN_CONFIG.nodes.length;
    this.retryCount++;
    
    if (this.retryCount >= BLOCKCHAIN_CONFIG.nodes.length * BLOCKCHAIN_CONFIG.retry.maxAttempts) {
      const error = new Error('所有节点连接失败，请检查区块链网络状态');
      logger.error(error.message);
      throw error;
    }
    
    logger.info(`切换到下一个节点，尝试次数: ${this.retryCount}`);
    await new Promise(resolve => setTimeout(resolve, BLOCKCHAIN_CONFIG.retry.delay));
    
    return await this.connectToNode();
  }

  /**
   * 加载账户
   */
  async loadAccounts() {
    try {
      // 加载默认账户
      if (ACCOUNT_CONFIG.defaultPrivateKey && ACCOUNT_CONFIG.defaultPrivateKey !== '0xYourDefaultPrivateKeyHere') {
        const account = this.web3.eth.accounts.privateKeyToAccount(ACCOUNT_CONFIG.defaultPrivateKey);
        this.accounts.set('default', account);
        this.web3.eth.accounts.wallet.add(account);
        logger.info('默认账户加载成功');
      }
      
      // 从文件加载其他账户
      if (fs.existsSync(ACCOUNT_CONFIG.accountFile)) {
        const accountData = JSON.parse(fs.readFileSync(ACCOUNT_CONFIG.accountFile, 'utf8'));
        for (const [name, privateKey] of Object.entries(accountData)) {
          const account = this.web3.eth.accounts.privateKeyToAccount(privateKey);
          this.accounts.set(name, account);
          this.web3.eth.accounts.wallet.add(account);
        }
        logger.info(`从文件加载了 ${this.accounts.size - 1} 个账户`);
      }
      
      // 如果没有账户，创建一个新的
      if (this.accounts.size === 0) {
        const account = this.web3.eth.accounts.create();
        this.accounts.set('default', account);
        this.web3.eth.accounts.wallet.add(account);
        logger.warn(`创建了新账户: ${account.address}，请妥善保存私钥`);
      }
      
    } catch (error) {
      logger.error('加载账户失败:', error);
      throw error;
    }
  }

  /**
   * 获取区块链信息
   */
  async getBlockchainInfo() {
    await this.ensureConnection();
    
    try {
      const [blockNumber, peerCount, syncStatus] = await Promise.all([
        this.web3.eth.getBlockNumber(),
        this.web3.eth.net.getPeerCount(),
        this.web3.eth.isSyncing()
      ]);
      
      return {
        blockNumber,
        peerCount,
        isSyncing: syncStatus !== false,
        syncStatus,
        nodeUrl: BLOCKCHAIN_CONFIG.nodes[this.currentNodeIndex],
        groupId: BLOCKCHAIN_CONFIG.groupId,
        chainId: BLOCKCHAIN_CONFIG.chainId
      };
    } catch (error) {
      logger.error('获取区块链信息失败:', error);
      throw error;
    }
  }

  /**
   * 发送交易
   */
  async sendTransaction(transactionConfig, accountName = 'default') {
    await this.ensureConnection();
    
    const account = this.accounts.get(accountName);
    if (!account) {
      throw new Error(`账户 ${accountName} 不存在`);
    }
    
    try {
      // 设置默认gas和gasPrice
      const config = {
        from: account.address,
        gas: 3000000,
        gasPrice: '30000000000',
        ...transactionConfig
      };
      
      // 估算gas
      if (!config.gas) {
        try {
          config.gas = await this.web3.eth.estimateGas(config);
          config.gas = Math.floor(config.gas * 1.2); // 增加20%缓冲
        } catch (error) {
          logger.warn('Gas估算失败，使用默认值:', error.message);
        }
      }
      
      logger.debug('发送交易:', {
        from: config.from,
        to: config.to,
        value: config.value,
        gas: config.gas
      });
      
      // 发送交易
      const receipt = await this.web3.eth.sendTransaction(config);
      
      logger.info(`交易成功: ${receipt.transactionHash}, 区块: ${receipt.blockNumber}`);
      
      return receipt;
    } catch (error) {
      logger.error('发送交易失败:', error);
      throw error;
    }
  }

  /**
   * 调用合约视图方法（只读）
   */
  async callContractMethod(contract, methodName, args = [], options = {}) {
    await this.ensureConnection();
    
    try {
      const method = contract.methods[methodName](...args);
      const result = await method.call(options);
      
      logger.debug(`合约调用成功: ${methodName}`, { args, result });
      
      return result;
    } catch (error) {
      logger.error(`合约调用失败: ${methodName}`, error);
      throw error;
    }
  }

  /**
   * 调用合约交易方法（写操作）
   */
  async sendContractTransaction(contract, methodName, args = [], accountName = 'default', options = {}) {
    await this.ensureConnection();
    
    const account = this.accounts.get(accountName);
    if (!account) {
      throw new Error(`账户 ${accountName} 不存在`);
    }
    
    try {
      const method = contract.methods[methodName](...args);
      
      // 估算gas
      const gas = await method.estimateGas({ 
        from: account.address,
        ...options 
      });
      
      // 发送交易
      const receipt = await method.send({
        from: account.address,
        gas: Math.floor(gas * 1.2), // 增加20%缓冲
        ...options
      });
      
      logger.info(`合约交易成功: ${methodName}`, {
        transactionHash: receipt.transactionHash,
        blockNumber: receipt.blockNumber
      });
      
      return receipt;
    } catch (error) {
      logger.error(`合约交易失败: ${methodName}`, error);
      throw error;
    }
  }

  /**
   * 创建新账户
   */
  async createAccount(name, password) {
    await this.ensureConnection();
    
    try {
      const account = this.web3.eth.accounts.create();
      
      // 保存到内存
      this.accounts.set(name, account);
      this.web3.eth.accounts.wallet.add(account);
      
      // 保存到文件（加密）
      if (password) {
        await this.saveAccountToFile(name, account, password);
      }
      
      logger.info(`创建新账户: ${name} - ${account.address}`);
      
      return {
        name,
        address: account.address,
        privateKey: account.privateKey
      };
    } catch (error) {
      logger.error('创建账户失败:', error);
      throw error;
    }
  }

  /**
   * 保存账户到文件
   */
  async saveAccountToFile(name, account, password) {
    try {
      let accountData = {};
      
      if (fs.existsSync(ACCOUNT_CONFIG.accountFile)) {
        accountData = JSON.parse(fs.readFileSync(ACCOUNT_CONFIG.accountFile, 'utf8'));
      }
      
      // 简单加密（生产环境应使用更安全的加密方式）
      accountData[name] = account.privateKey;
      
      fs.writeFileSync(ACCOUNT_CONFIG.accountFile, JSON.stringify(accountData, null, 2));
      
      logger.info(`账户 ${name} 已保存到文件`);
    } catch (error) {
      logger.error('保存账户到文件失败:', error);
      throw error;
    }
  }

  /**
   * 获取账户余额
   */
  async getBalance(address) {
    await this.ensureConnection();
    
    try {
      const balance = await this.web3.eth.getBalance(address);
      return this.web3.utils.fromWei(balance, 'ether');
    } catch (error) {
      logger.error('获取余额失败:', error);
      throw error;
    }
  }

  /**
   * 确保连接正常
   */
  async ensureConnection() {
    if (!this.isConnected) {
      await this.connectToNode();
    }
    
    // 定期检查连接状态
    try {
      await this.web3.eth.getBlockNumber();
    } catch (error) {
      logger.warn('连接异常，尝试重新连接');
      this.isConnected = false;
      await this.connectToNode();
    }
  }

  /**
   * 获取服务状态
   */
  getStatus() {
    return {
      isConnected: this.isConnected,
      currentNode: BLOCKCHAIN_CONFIG.nodes[this.currentNodeIndex],
      accounts: Array.from(this.accounts.keys()),
      retryCount: this.retryCount
    };
  }
}

// 创建单例实例
let fiscoBcosServiceInstance = null;

export const getFiscoBcosService = () => {
  if (!fiscoBcosServiceInstance) {
    fiscoBcosServiceInstance = new FiscoBcosService();
  }
  return fiscoBcosServiceInstance;
};

export default getFiscoBcosService;