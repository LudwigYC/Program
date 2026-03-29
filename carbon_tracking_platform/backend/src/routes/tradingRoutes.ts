import express from 'express';
import {
  createTransaction,
  executeTransaction,
  getMyTransactions,
  getAllTransactions,
  getTransaction,
  getTransactionStats,
  cancelTransaction,
  getTransactionHistory
} from '../controllers/tradingController';
import { authenticate, authorize } from '../middleware/auth';
import { validate, transactionSchema, transactionIdSchema } from '../middleware/validation';

const router = express.Router();

// 所有路由需要认证
router.use(authenticate);

// 公司用户路由 - 创建和执行交易
router.post(
  '/create',
  authorize('company'),
  validate({ body: transactionSchema }),
  createTransaction
);

router.post(
  '/execute/:transactionId',
  authorize('company'),
  validate({ params: transactionIdSchema }),
  executeTransaction
);

router.patch(
  '/cancel/:transactionId',
  authorize('company'),
  validate({ params: transactionIdSchema }),
  cancelTransaction
);

router.get(
  '/my-transactions',
  authorize('company'),
  getMyTransactions
);

router.get(
  '/my-transactions/history',
  authorize('company'),
  getTransactionHistory
);

router.get(
  '/my-stats',
  authorize('company'),
  getTransactionStats
);

// 管理员路由 - 查看所有交易
router.get(
  '/all',
  authorize('admin'),
  getAllTransactions
);

// 通用路由 - 查看特定交易
router.get(
  '/:transactionId',
  validate({ params: transactionIdSchema }),
  getTransaction
);

export default router;