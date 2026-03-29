import express from 'express';
import {
  submitCarbonData,
  getMyCarbonData,
  verifyCarbonData,
  getPendingVerification,
  getAllCarbonData,
  getCompanyCarbonCredits
} from '../controllers/carbonController';
import { authenticate, authorize } from '../middleware/auth';
import { 
  validate, 
  carbonDataSchema, 
  carbonDataIdSchema,
  carbonDataQuerySchema 
} from '../middleware/validation';

const router = express.Router();

// 所有路由需要认证
router.use(authenticate);

// 公司用户路由 - 提交和查看自己的碳数据
router.post(
  '/submit',
  authorize('company'),
  validate({ body: carbonDataSchema }),
  submitCarbonData
);

router.get(
  '/my-data',
  authorize('company'),
  validate({ query: carbonDataQuerySchema }),
  getMyCarbonData
);

router.get(
  '/my-credits',
  authorize('company'),
  getCompanyCarbonCredits
);

// 验证者和管理员路由 - 验证碳数据
router.patch(
  '/verify/:carbonDataId',
  authorize('verifier', 'admin'),
  validate({ params: carbonDataIdSchema }),
  verifyCarbonData
);

router.get(
  '/pending',
  authorize('verifier', 'admin'),
  getPendingVerification
);

// 管理员路由 - 查看所有碳数据
router.get(
  '/all',
  authorize('admin'),
  validate({ query: carbonDataQuerySchema }),
  getAllCarbonData
);

export default router;