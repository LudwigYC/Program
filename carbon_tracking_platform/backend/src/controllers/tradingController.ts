import { Response } from 'express';
import { AuthRequest } from '../middleware/auth';
import { catchAsync } from '../middleware/errorHandler';
import tradingService from '../services/tradingService';

export const createTransaction = catchAsync(async (req: AuthRequest, res: Response) => {
  if (!req.user) {
    return res.status(401).json({
      status: 'error',
      message: '用户未认证'
    });
  }

  const transaction = await tradingService.createTransaction(
    req.user.userId,
    req.body
  );

  res.status(201).json({
    status: 'success',
    data: transaction
  });
});

export const executeTransaction = catchAsync(async (req: AuthRequest, res: Response) => {
  if (!req.user) {
    return res.status(401).json({
      status: 'error',
      message: '用户未认证'
    });
  }

  const { transactionId } = req.params;
  
  // 确保transactionId是字符串类型
  const txId = transactionId as string;

  const transaction = await tradingService.executeTransaction(txId);

  res.json({
    status: 'success',
    data: transaction
  });
});

export const getMyTransactions = catchAsync(async (req: AuthRequest, res: Response) => {
  if (!req.user) {
    return res.status(401).json({
      status: 'error',
      message: '用户未认证'
    });
  }

  const transactions = await tradingService.getUserTransactions(req.user.userId);

  res.json({
    status: 'success',
    data: transactions
  });
});

export const getAllTransactions = catchAsync(async (req: AuthRequest, res: Response) => {
  if (!req.user) {
    return res.status(401).json({
      status: 'error',
      message: '用户未认证'
    });
  }

  const transactions = await tradingService.getAllTransactions();

  res.json({
    status: 'success',
    data: transactions
  });
});

export const getTransaction = catchAsync(async (req: AuthRequest, res: Response) => {
  if (!req.user) {
    return res.status(401).json({
      status: 'error',
      message: '用户未认证'
    });
  }

  const { transactionId } = req.params;
  
  // 确保transactionId是字符串类型
  const txId = transactionId as string;

  const transaction = await tradingService.getTransactionById(txId);

  res.json({
    status: 'success',
    data: transaction
  });
});

export const getTransactionStats = catchAsync(async (req: AuthRequest, res: Response) => {
  if (!req.user) {
    return res.status(401).json({
      status: 'error',
      message: '用户未认证'
    });
  }

  // 可选：可以传递userId来获取特定用户的统计，不传则获取所有统计
  const { userId } = req.query;
  const targetUserId = userId ? userId as string : req.user.userId;

  const stats = await tradingService.getTransactionStats(targetUserId);

  res.json({
    status: 'success',
    data: stats
  });
});

export const cancelTransaction = catchAsync(async (req: AuthRequest, res: Response) => {
  if (!req.user) {
    return res.status(401).json({
      status: 'error',
      message: '用户未认证'
    });
  }

  const { transactionId } = req.params;
  const txId = transactionId as string;

  // 这里需要先获取交易详情来验证权限
  const transaction = await tradingService.getTransactionById(txId);
  
  if (!transaction) {
    return res.status(404).json({
      status: 'error',
      message: '交易未找到'
    });
  }

  // 检查用户是否有权限取消此交易（只能是交易发起方）
  if (transaction.fromCompany._id.toString() !== req.user.userId) {
    return res.status(403).json({
      status: 'error',
      message: '没有权限取消此交易'
    });
  }

  // 只有pending状态的交易可以取消
  if (transaction.status !== 'pending') {
    return res.status(400).json({
      status: 'error',
      message: `无法取消状态为${transaction.status}的交易`
    });
  }

  // 更新交易状态为取消
  transaction.status = 'failed';
  await transaction.save();

  res.json({
    status: 'success',
    data: transaction,
    message: '交易已取消'
  });
});

export const getTransactionHistory = catchAsync(async (req: AuthRequest, res: Response) => {
  if (!req.user) {
    return res.status(401).json({
      status: 'error',
      message: '用户未认证'
    });
  }

  const { page = 1, limit = 10, status, type } = req.query;
  
  const transactions = await tradingService.getUserTransactions(req.user.userId);
  
  // 应用过滤条件
  let filteredTransactions = transactions;
  
  if (status) {
    filteredTransactions = filteredTransactions.filter(
      (tx: any) => tx.status === status
    );
  }
  
  if (type) {
    if (type === 'sent') {
      filteredTransactions = filteredTransactions.filter(
        (tx: any) => tx.fromCompany._id.toString() === req.user!.userId
      );
    } else if (type === 'received') {
      filteredTransactions = filteredTransactions.filter(
        (tx: any) => tx.toCompany._id.toString() === req.user!.userId
      );
    }
  }
  
  // 分页
  const pageNum = parseInt(page as string);
  const limitNum = parseInt(limit as string);
  const startIndex = (pageNum - 1) * limitNum;
  const endIndex = pageNum * limitNum;
  
  const paginatedTransactions = filteredTransactions.slice(startIndex, endIndex);

  res.json({
    status: 'success',
    data: {
      transactions: paginatedTransactions,
      pagination: {
        currentPage: pageNum,
        pageSize: limitNum,
        totalItems: filteredTransactions.length,
        totalPages: Math.ceil(filteredTransactions.length / limitNum)
      }
    }
  });
});