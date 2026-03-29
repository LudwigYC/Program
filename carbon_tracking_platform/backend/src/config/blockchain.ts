export interface BlockchainConfig {
  rpcUrl: string;
  chainId: number;
  contractAddress: string;
  privateKey: string;
}

export const getBlockchainConfig = (): BlockchainConfig => {
  return {
    rpcUrl: process.env.BLOCKCHAIN_RPC_URL || 'http://localhost:8545',
    chainId: parseInt(process.env.CHAIN_ID || '1337'),
    contractAddress: process.env.CONTRACT_ADDRESS || '0x1234567890123456789012345678901234567890',
    privateKey: process.env.PRIVATE_KEY || '0xprivatekey'
  };
};

// 模拟区块链交互
export const blockchainService = {
  async submitTransaction(txData: any): Promise<string> {
    // 模拟区块链交易提交
    console.log('提交区块链交易:', txData);
    return `0x${Math.random().toString(16).substr(2)}`;
  },
  
  async getTransactionReceipt(txHash: string): Promise<any> {
    // 模拟获取交易收据
    return {
      status: 'success',
      blockNumber: Math.floor(Math.random() * 10000),
      gasUsed: '21000'
    };
  }
};