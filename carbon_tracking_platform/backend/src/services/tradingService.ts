import Transaction, { ITransaction } from '../models/Transaction';
import User, { IUser } from '../models/User';
import { BlockchainService } from './blockchainService';
import { AppError } from '../middleware/errorHandler';

// 创建区块链服务实例
const blockchainService = new BlockchainService();

export class TradingService {
  // 创建交易
  async createTransaction(fromCompanyId: string, data: {
    toCompany: string;
    amount: number;
    price: number;
  }): Promise<ITransaction> {
    // 检查卖方是否存在且有足够碳积分
    const seller = await User.findById(fromCompanyId);
    if (!seller) {
      throw new AppError('卖方公司未找到', 404);
    }

    if (seller.carbonCredits < data.amount) {
      throw new AppError('碳积分不足，无法完成交易');
    }

    // 检查买方是否存在
    const buyer = await User.findById(data.toCompany);
    if (!buyer) {
      throw new AppError('买方公司未找到', 404);
    }

    // 检查不能与自己交易
    if (fromCompanyId === data.toCompany) {
      throw new AppError('不能与自己进行交易');
    }

    // 创建交易记录
    const transaction = new Transaction({
      ...data,
      fromCompany: fromCompanyId
    });

    return await transaction.save();
  }

  // 执行交易（上链）
  async executeTransaction(transactionId: string): Promise<ITransaction> {
    const transaction = await Transaction.findById(transactionId)
      .populate('fromCompany')
      .populate('toCompany');

    if (!transaction) {
      throw new AppError('交易未找到', 404);
    }

    if (transaction.status !== 'pending') {
      throw new AppError(`交易状态为${transaction.status}，无法执行`);
    }

    try {
      // 提交到区块链
      const txHash = await blockchainService.submitTransaction({
        from: transaction.fromCompany._id.toString(),
        to: transaction.toCompany._id.toString(),
        amount: transaction.amount,
        price: transaction.price,
        timestamp: new Date().toISOString()
      });

      transaction.txHash = txHash;
      transaction.status = 'on-chain';

      // 获取交易收据
      const receipt = await blockchainService.getTransactionReceipt(txHash);
      
      if (receipt.success) {
        transaction.blockchainConfirmed = true;
        transaction.status = 'completed';
        transaction.completedAt = new Date();

        // 更新买卖双方的碳积分
        await User.findByIdAndUpdate(
          transaction.fromCompany._id,
          { $inc: { carbonCredits: -transaction.amount } }
        );
        await User.findByIdAndUpdate(
          transaction.toCompany._id,
          { $inc: { carbonCredits: transaction.amount } }
        );
      } else {
        transaction.status = 'failed';
        throw new AppError('区块链交易失败');
      }

      return await transaction.save();
    } catch (error: any) {
      // 如果交易失败，更新状态
      if (transaction) {
        transaction.status = 'failed';
        await transaction.save();
      }
      
      throw new AppError(`交易上链失败: ${error.message}`);
    }
  }

  // 获取用户交易记录
  async getUserTransactions(userId: string) {
    return await Transaction.find({
      $or: [{ fromCompany: userId }, { toCompany: userId }]
    })
      .populate('fromCompany', 'companyName username')
      .populate('toCompany', 'companyName username')
      .sort({ createdAt: -1 });
  }

  // 获取所有交易记录（管理员）
  async getAllTransactions() {
    return await Transaction.find()
      .populate('fromCompany', 'companyName username')
      .populate('toCompany', 'companyName username')
      .sort({ createdAt: -1 });
  }

  // 获取交易详情
  async getTransactionById(transactionId: string) {
    const transaction = await Transaction.findById(transactionId)
      .populate('fromCompany', 'companyName username carbonCredits')
      .populate('toCompany', 'companyName username carbonCredits');

    if (!transaction) {
      throw new AppError('交易未找到', 404);
    }

    return transaction;
  }

  // 获取交易统计数据
  async getTransactionStats(userId?: string) {
    const matchStage: any = {};
    if (userId) {
      matchStage.$or = [
        { fromCompany: userId },
        { toCompany: userId }
      ];
    }

    const stats = await Transaction.aggregate([
      { $match: matchStage },
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 },
          totalAmount: { $sum: '$amount' },
          totalValue: { $sum: { $multiply: ['$amount', '$price'] } }
        }
      }
    ]);

    return stats;
  }
}

export default new TradingService();