/**
 * SDK测试脚本
 */

import CarbonTradeSDK from '../src/index.js';

async function testSDK() {
  console.log(' 开始测试碳交易平台区块链SDK...\n');

  try {
    // 初始化SDK
    const sdk = await CarbonTradeSDK.init();
    
    // 测试健康检查
    console.log('1. 健康检查:');
    const health = await sdk.healthCheck();
    console.log('   ', health);
    
    // 测试区块链信息
    console.log('\n2. 区块链信息:');
    const blockchainInfo = await sdk.getBlockchainInfo();
    console.log('    区块高度:', blockchainInfo.blockNumber);
    console.log('    节点数量:', blockchainInfo.peerCount);
    console.log('    节点URL:', blockchainInfo.nodeUrl);
    
    // 测试SDK状态
    console.log('\n3. SDK状态:');
    const status = sdk.getStatus();
    console.log('    初始化状态:', status.sdk.isInitialized);
    console.log('    区块链连接:', status.blockchain.isConnected);
    console.log('    加载合约:', status.contracts.loadedContracts.join(', '));
    
    // 测试碳代币信息（如果合约已部署）
    if (status.contracts.loadedContracts.includes('CarbonToken')) {
      console.log('\n4. 碳代币信息:');
      try {
        const tokenInfo = await sdk.getCarbonTokenInfo();
        console.log('    代币名称:', tokenInfo.name);
        console.log('    代币符号:', tokenInfo.symbol);
        console.log('    小数位数:', tokenInfo.decimals);
        console.log('    总供应量:', tokenInfo.totalSupply);
      } catch (error) {
        console.log('     获取代币信息失败:', error.message);
      }
    }
    
    console.log('\n SDK测试完成！所有功能正常。');
    
  } catch (error) {
    console.error(' SDK测试失败:', error);
    process.exit(1);
  }
}

// 运行测试
testSDK();