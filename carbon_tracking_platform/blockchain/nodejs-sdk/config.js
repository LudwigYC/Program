/**
 * 区块链SDK配置
 * 配置FISCO BCOS节点连接和合约信息
 */

import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// 加载环境变量
dotenv.config({ path: join(__dirname, '../../.env') });

// 区块链节点配置
export const BLOCKCHAIN_CONFIG = {
  // 节点RPC地址
  nodes: [
    'http://127.0.0.1:8545',
    'http://127.0.0.1:8546', 
    'http://127.0.0.1:8547',
    'http://127.0.0.1:8548'
  ],
  
  // 群组ID
  groupId: process.env.BLOCKCHAIN_GROUP_ID || 'group0',
  
  // 链ID
  chainId: process.env.BLOCKCHAIN_CHAIN_ID || 'chain01',
  
  // 超时配置（毫秒）
  timeout: 30000,
  
  // 重试配置
  retry: {
    maxAttempts: 3,
    delay: 1000
  }
};

// 合约配置（部署后更新这些地址）
export const CONTRACT_ADDRESSES = {
  CarbonToken: process.env.CARBON_TOKEN_ADDRESS || '0xYourCarbonTokenAddressHere',
  CarbonTrading: process.env.CARBON_TRADING_ADDRESS || '0xYourCarbonTradingAddressHere', 
  CarbonFootprint: process.env.CARBON_FOOTPRINT_ADDRESS || '0xYourCarbonFootprintAddressHere'
};

// 合约ABI文件路径
export const CONTRACT_ABI_PATHS = {
  CarbonToken: join(__dirname, '../../contracts/build/CarbonToken.abi'),
  CarbonTrading: join(__dirname, '../../contracts/build/CarbonTrading.abi'),
  CarbonFootprint: join(__dirname, '../../contracts/build/CarbonFootprint.abi')
};

// 账户配置
export const ACCOUNT_CONFIG = {
  // 默认账户私钥（仅用于测试，生产环境应从安全存储获取）
  defaultPrivateKey: process.env.DEFAULT_PRIVATE_KEY || '0xYourDefaultPrivateKeyHere',
  
  // 账户文件路径
  accountFile: process.env.ACCOUNT_FILE_PATH || './accounts.json'
};

// 日志配置
export const LOG_CONFIG = {
  level: process.env.LOG_LEVEL || 'info',
  file: process.env.LOG_FILE || './logs/blockchain-sdk.log',
  console: process.env.LOG_CONSOLE !== 'false'
};

// 监控配置
export const MONITOR_CONFIG = {
  enabled: process.env.MONITOR_ENABLED === 'true',
  interval: parseInt(process.env.MONITOR_INTERVAL) || 60000
};

export default {
  BLOCKCHAIN_CONFIG,
  CONTRACT_ADDRESSES, 
  CONTRACT_ABI_PATHS,
  ACCOUNT_CONFIG,
  LOG_CONFIG,
  MONITOR_CONFIG
};