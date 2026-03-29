import express from 'express';
import {
  register,
  login,
  getProfile,
  updateProfile,
  getAllUsers,
  getMyCarbonCredits,
  checkPermission,
  getUserById,
  updateUserRole,
  changePassword,
  deleteUser,
  refreshToken
} from '../controllers/userController';
import { authenticate, authorize } from '../middleware/auth';
import { 
  validate, 
  userRegistrationSchema, 
  userLoginSchema,
  userIdSchema 
} from '../middleware/validation';

const router = express.Router();

// 公开路由 - 注册和登录
router.post(
  '/register',
  validate({ body: userRegistrationSchema }),
  register
);

router.post(
  '/login',
  validate({ body: userLoginSchema }),
  login
);

// 需要认证的路由 - 用户资料管理
router.use(authenticate);

router.get('/profile', getProfile);
router.patch('/profile', updateProfile);
router.get('/my-carbon-credits', getMyCarbonCredits);
router.post('/check-permission', checkPermission);
router.post('/change-password', changePassword);
router.post('/refresh-token', refreshToken);

// 管理员路由 - 用户管理
router.get(
  '/all',
  authorize('admin'),
  getAllUsers
);

router.get(
  '/:userId',
  authorize('admin'),
  validate({ params: userIdSchema }),
  getUserById
);

router.patch(
  '/:userId/role',
  authorize('admin'),
  validate({ params: userIdSchema }),
  updateUserRole
);

router.delete(
  '/:userId',
  authorize('admin'),
  validate({ params: userIdSchema }),
  deleteUser
);

export default router;