/**
 * 智能合约服务
 * 封装碳交易平台智能合约的调用方法
 */

import fs from 'fs';
import Web3 from 'web3';
import { 
  CONTRACT_ADDRESSES, 
  CONTRACT_ABI_PATHS 
} from './config.js';
import { getFiscoBcosService } from './fiscoBcosService.js';
import { createLogger } from './utils/logger.js';

const logger = createLogger('ContractService');

export class ContractService {
  constructor() {
    this.fiscoService = getFiscoBcosService();
    this.contracts = new Map();
    this.abis = new Map();
    
    this.init();
  }

  /**
   * 初始化合约服务
   */
  async init() {
    try {
      await this.loadContractABIs();
      await this.initContracts();
      logger.info('合约服务初始化完成');
    } catch (error) {
      logger.error('合约服务初始化失败:', error);
      throw error;
    }
  }

  /**
   * 加载合约ABI文件
   */
  async loadContractABIs() {
    try {
      for (const [contractName, abiPath] of Object.entries(CONTRACT_ABI_PATHS)) {
        if (fs.existsSync(abiPath)) {
          const abi = JSON.parse(fs.readFileSync(abiPath, 'utf8'));
          this.abis.set(contractName, abi);
          logger.debug(`加载合约ABI: ${contractName}`);
        } else {
          logger.warn(`合约ABI文件不存在: ${abiPath}`);
        }
      }
    } catch (error) {
      logger.error('加载合约ABI失败:', error);
      throw error;
    }
  }

  /**
   * 初始化合约实例
   */
  async initContracts() {
    await this.fiscoService.ensureConnection();
    
    for (const [contractName, address] of Object.entries(CONTRACT_ADDRESSES)) {
      const abi = this.abis.get(contractName);
      
      if (!abi) {
        logger.warn(`跳过合约 ${contractName}，ABI未加载`);
        continue;
      }
      
      if (address === '0xYourCarbonTokenAddressHere') {
        logger.warn(`合约 ${contractName} 地址未配置，请部署后更新配置`);
        continue;
      }
      
      try {
        const contract = new this.fiscoService.web3.eth.Contract(abi, address);
        this.contracts.set(contractName, contract);
        logger.info(`初始化合约: ${contractName} - ${address}`);
      } catch (error) {
        logger.error(`初始化合约 ${contractName} 失败:`, error);
      }
    }
  }

  // ==================== CarbonToken 合约方法 ====================

  /**
   * 获取碳代币余额
   */
  async getCarbonTokenBalance(accountAddress) {
    const contract = this.contracts.get('CarbonToken');
    if (!contract) throw new Error('CarbonToken合约未初始化');
    
    return await this.fiscoService.callContractMethod(
      contract, 
      'balanceOf', 
      [accountAddress]
    );
  }

  /**
   * 授权碳代币使用
   */
  async approveCarbonToken(spender, amount, accountName = 'default') {
    const contract = this.contracts.get('CarbonToken');
    if (!contract) throw new Error('CarbonToken合约未初始化');
    
    return await this.fiscoService.sendContractTransaction(
      contract,
      'approve',
      [spender, amount],
      accountName
    );
  }

  /**
   * 转移碳代币
   */
  async transferCarbonToken(to, amount, accountName = 'default') {
    const contract = this.contracts.get('CarbonToken');
    if (!contract) throw new Error('CarbonToken合约未初始化');
    
    return await this.fiscoService.sendContractTransaction(
      contract,
      'transfer',
      [to, amount],
      accountName
    );
  }

  /**
   * 获取碳代币信息
   */
  async getCarbonTokenInfo() {
    const contract = this.contracts.get('CarbonToken');
    if (!contract) throw new Error('CarbonToken合约未初始化');
    
    const [name, symbol, decimals, totalSupply, owner] = await Promise.all([
      this.fiscoService.callContractMethod(contract, 'name'),
      this.fiscoService.callContractMethod(contract, 'symbol'),
      this.fiscoService.callContractMethod(contract, 'decimals'),
      this.fiscoService.callContractMethod(contract, 'totalSupply'),
      this.fiscoService.callContractMethod(contract, 'owner')
    ]);
    
    return {
      name,
      symbol,
      decimals: parseInt(decimals),
      totalSupply: this.fiscoService.web3.utils.fromWei(totalSupply, 'ether'),
      owner
    };
  }

  // ==================== CarbonTrading 合约方法 ====================

  /**
   * 创建卖出订单
   */
  async createSellOrder(amount, price, accountName = 'default') {
    const contract = this.contracts.get('CarbonTrading');
    if (!contract) throw new Error('CarbonTrading合约未初始化');
    
    // 首先需要授权交易合约使用碳代币
    const tradingAddress = CONTRACT_ADDRESSES.CarbonTrading;
    await this.approveCarbonToken(tradingAddress, amount, accountName);
    
    return await this.fiscoService.sendContractTransaction(
      contract,
      'createSellOrder',
      [amount, price],
      accountName
    );
  }

  /**
   * 购买订单
   */
  async buyOrder(orderId, value, accountName = 'default') {
    const contract = this.contracts.get('CarbonTrading');
    if (!contract) throw new Error('CarbonTrading合约未初始化');
    
    return await this.fiscoService.sendContractTransaction(
      contract,
      'buyOrder',
      [orderId],
      accountName,
      { value: this.fiscoService.web3.utils.toWei(value, 'ether') }
    );
  }

  /**
   * 取消订单
   */
  async cancelOrder(orderId, accountName = 'default') {
    const contract = this.contracts.get('CarbonTrading');
    if (!contract) throw new Error('CarbonTrading合约未初始化');
    
    return await this.fiscoService.sendContractTransaction(
      contract,
      'cancelOrder',
      [orderId],
      accountName
    );
  }

  /**
   * 获取订单详情
   */
  async getOrder(orderId) {
    const contract = this.contracts.get('CarbonTrading');
    if (!contract) throw new Error('CarbonTrading合约未初始化');
    
    return await this.fiscoService.callContractMethod(
      contract,
      'getOrder',
      [orderId]
    );
  }

  /**
   * 获取活跃订单列表
   */
  async getActiveOrders() {
    const contract = this.contracts.get('CarbonTrading');
    if (!contract) throw new Error('CarbonTrading合约未初始化');
    
    return await this.fiscoService.callContractMethod(
      contract,
      'getActiveOrders'
    );
  }

  /**
   * 获取用户订单列表
   */
  async getUserOrders(userAddress) {
    const contract = this.contracts.get('CarbonTrading');
    if (!contract) throw new Error('CarbonTrading合约未初始化');
    
    return await this.fiscoService.callContractMethod(
      contract,
      'getUserOrders',
      [userAddress]
    );
  }

  /**
   * 获取交易对信息
   */
  async getTradingPair(pair = 'CTK/USD') {
    const contract = this.contracts.get('CarbonTrading');
    if (!contract) throw new Error('CarbonTrading合约未初始化');
    
    return await this.fiscoService.callContractMethod(
      contract,
      'getTradingPair',
      [pair]
    );
  }

  // ==================== CarbonFootprint 合约方法 ====================

  /**
   * 记录碳足迹
   */
  async recordFootprint(emissionType, amount, description, location, accountName = 'default') {
    const contract = this.contracts.get('CarbonFootprint');
    if (!contract) throw new Error('CarbonFootprint合约未初始化');
    
    return await this.fiscoService.sendContractTransaction(
      contract,
      'recordFootprint',
      [emissionType, amount, description, location],
      accountName
    );
  }

  /**
   * 验证碳足迹记录
   */
  async verifyFootprint(recordId, accountName = 'default') {
    const contract = this.contracts.get('CarbonFootprint');
    if (!contract) throw new Error('CarbonFootprint合约未初始化');
    
    return await this.fiscoService.sendContractTransaction(
      contract,
      'verifyRecord',
      [recordId],
      accountName
    );
  }

  /**
   * 获取碳足迹记录
   */
  async getFootprintRecord(recordId) {
    const contract = this.contracts.get('CarbonFootprint');
    if (!contract) throw new Error('CarbonFootprint合约未初始化');
    
    return await this.fiscoService.callContractMethod(
      contract,
      'getRecord',
      [recordId]
    );
  }

  /**
   * 获取实体碳足迹汇总
   */
  async getEntityFootprintSummary(entityAddress) {
    const contract = this.contracts.get('CarbonFootprint');
    if (!contract) throw new Error('CarbonFootprint合约未初始化');
    
    return await this.fiscoService.callContractMethod(
      contract,
      'getEntitySummary',
      [entityAddress]
    );
  }

  /**
   * 获取实体碳足迹记录列表
   */
  async getEntityFootprintRecords(entityAddress) {
    const contract = this.contracts.get('CarbonFootprint');
    if (!contract) throw new Error('CarbonFootprint合约未初始化');
    
    return await this.fiscoService.callContractMethod(
      contract,
      'getEntityRecords',
      [entityAddress]
    );
  }

  /**
   * 计算碳足迹评级
   */
  async calculateCarbonRating(entityAddress) {
    const contract = this.contracts.get('CarbonFootprint');
    if (!contract) throw new Error('CarbonFootprint合约未初始化');
    
    return await this.fiscoService.callContractMethod(
      contract,
      'calculateCarbonRating',
      [entityAddress]
    );
  }

  /**
   * 检查是否为验证人
   */
  async isVerifier(address) {
    const contract = this.contracts.get('CarbonFootprint');
    if (!contract) throw new Error('CarbonFootprint合约未初始化');
    
    return await this.fiscoService.callContractMethod(
      contract,
      'isVerifier',
      [address]
    );
  }

  // ==================== 工具方法 ====================

  /**
   * 部署新合约
   */
  async deployContract(contractName, abi, bytecode, constructorArgs = [], accountName = 'default') {
    await this.fiscoService.ensureConnection();
    
    try {
      const contract = new this.fiscoService.web3.eth.Contract(abi);
      
      const deployTx = contract.deploy({
        data: bytecode,
        arguments: constructorArgs
      });
      
      const gas = await deployTx.estimateGas({ 
        from: this.fiscoService.accounts.get(accountName).address 
      });
      
      const deployedContract = await deployTx.send({
        from: this.fiscoService.accounts.get(accountName).address,
        gas: Math.floor(gas * 1.2)
      });
      
      logger.info(`合约部署成功: ${contractName} - ${deployedContract.options.address}`);
      
      // 保存到合约列表
      this.contracts.set(contractName, deployedContract);
      
      return deployedContract;
    } catch (error) {
      logger.error(`合约部署失败: ${contractName}`, error);
      throw error;
    }
  }

  /**
   * 获取合约实例
   */
  getContract(contractName) {
    const contract = this.contracts.get(contractName);
    if (!contract) {
      throw new Error(`合约 ${contractName} 未初始化`);
    }
    return contract;
  }

  /**
   * 更新合约地址
   */
  updateContractAddress(contractName, address) {
    if (this.contracts.has(contractName)) {
      const abi = this.abis.get(contractName);
      const contract = new this.fiscoService.web3.eth.Contract(abi, address);
      this.contracts.set(contractName, contract);
      logger.info(`更新合约地址: ${contractName} - ${address}`);
    }
  }

  /**
   * 获取服务状态
   */
  getStatus() {
    const contractStatus = {};
    for (const [name, contract] of this.contracts) {
      contractStatus[name] = {
        address: contract.options.address,
        methods: Object.keys(contract.methods)
      };
    }
    
    return {
      loadedContracts: Array.from(this.contracts.keys()),
      contractStatus
    };
  }
}

// 创建单例实例
let contractServiceInstance = null;

export const getContractService = () => {
  if (!contractServiceInstance) {
    contractServiceInstance = new ContractService();
  }
  return contractServiceInstance;
};

export default getContractService;