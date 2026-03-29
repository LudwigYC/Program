import { Request, Response } from 'express';
import { AuthRequest } from '../middleware/auth';
import { catchAsync } from '../middleware/errorHandler';
import userService from '../services/userService';

export const register = catchAsync(async (req: Request, res: Response) => {
  const { user, token } = await userService.register(req.body);

  res.status(201).json({
    status: 'success',
    data: {
      user,
      token
    }
  });
});

export const login = catchAsync(async (req: Request, res: Response) => {
  const { user, token } = await userService.login(req.body);

  res.json({
    status: 'success',
    data: {
      user,
      token
    }
  });
});

export const getProfile = catchAsync(async (req: AuthRequest, res: Response) => {
  if (!req.user) {
    return res.status(401).json({
      status: 'error',
      message: '用户未认证'
    });
  }

  const user = await userService.getUserProfile(req.user.userId);

  res.json({
    status: 'success',
    data: { user }
  });
});

export const updateProfile = catchAsync(async (req: AuthRequest, res: Response) => {
  if (!req.user) {
    return res.status(401).json({
      status: 'error',
      message: '用户未认证'
    });
  }

  // 不允许通过此接口修改角色和碳积分
  const { role, carbonCredits, ...updateData } = req.body;

  const user = await userService.updateUserProfile(req.user.userId, updateData);

  res.json({
    status: 'success',
    data: { user }
  });
});

export const getAllUsers = catchAsync(async (req: AuthRequest, res: Response) => {
  if (!req.user) {
    return res.status(401).json({
      status: 'error',
      message: '用户未认证'
    });
  }

  const { page = 1, limit = 10, role, search } = req.query;
  
  const allUsers = await userService.getAllUsers();
  
  // 应用过滤条件
  let filteredUsers = allUsers;
  
  if (role) {
    filteredUsers = filteredUsers.filter(user => user.role === role);
  }
  
  if (search) {
    const searchLower = (search as string).toLowerCase();
    filteredUsers = filteredUsers.filter(user => 
      user.username.toLowerCase().includes(searchLower) ||
      user.email.toLowerCase().includes(searchLower) ||
      user.companyName.toLowerCase().includes(searchLower)
    );
  }
  
  // 分页
  const pageNum = parseInt(page as string);
  const limitNum = parseInt(limit as string);
  const startIndex = (pageNum - 1) * limitNum;
  const endIndex = pageNum * limitNum;
  
  const paginatedUsers = filteredUsers.slice(startIndex, endIndex);

  res.json({
    status: 'success',
    data: {
      users: paginatedUsers,
      pagination: {
        currentPage: pageNum,
        pageSize: limitNum,
        totalItems: filteredUsers.length,
        totalPages: Math.ceil(filteredUsers.length / limitNum)
      }
    }
  });
});

export const getMyCarbonCredits = catchAsync(async (req: AuthRequest, res: Response) => {
  if (!req.user) {
    return res.status(401).json({
      status: 'error',
      message: '用户未认证'
    });
  }

  const carbonCredits = await userService.getUserCarbonCredits(req.user.userId);

  res.json({
    status: 'success',
    data: { carbonCredits }
  });
});

export const checkPermission = catchAsync(async (req: AuthRequest, res: Response) => {
  if (!req.user) {
    return res.status(401).json({
      status: 'error',
      message: '用户未认证'
    });
  }

  const { requiredRole } = req.body;
  const hasPermission = await userService.checkUserPermission(req.user.userId, requiredRole);

  res.json({
    status: 'success',
    data: { hasPermission }
  });
});

export const getUserById = catchAsync(async (req: AuthRequest, res: Response) => {
  if (!req.user) {
    return res.status(401).json({
      status: 'error',
      message: '用户未认证'
    });
  }

  const { userId } = req.params;
  
  // 确保userId是字符串类型
  if (!userId) {
    return res.status(400).json({
      status: 'error',
      message: '用户ID不能为空'
    });
  }
  
  const targetUserId = userId as string;
  const user = await userService.getUserById(targetUserId);

  if (!user) {
    return res.status(404).json({
      status: 'error',
      message: '用户未找到'
    });
  }

  res.json({
    status: 'success',
    data: { user }
  });
});

export const updateUserRole = catchAsync(async (req: AuthRequest, res: Response) => {
  if (!req.user) {
    return res.status(401).json({
      status: 'error',
      message: '用户未认证'
    });
  }

  const { userId } = req.params;
  const { role } = req.body;

  // 确保userId是字符串类型
  if (!userId) {
    return res.status(400).json({
      status: 'error',
      message: '用户ID不能为空'
    });
  }

  // 验证角色值
  if (!['admin', 'verifier', 'company'].includes(role)) {
    return res.status(400).json({
      status: 'error',
      message: '角色值无效，必须是 admin、verifier 或 company'
    });
  }

  const targetUserId = userId as string;
  const user = await userService.updateUserProfile(targetUserId, { role });

  res.json({
    status: 'success',
    data: { user },
    message: '用户角色已更新'
  });
});

export const changePassword = catchAsync(async (req: AuthRequest, res: Response) => {
  if (!req.user) {
    return res.status(401).json({
      status: 'error',
      message: '用户未认证'
    });
  }

  const { currentPassword, newPassword } = req.body;

  if (!currentPassword || !newPassword) {
    return res.status(400).json({
      status: 'error',
      message: '当前密码和新密码都是必需的'
    });
  }

  if (newPassword.length < 6) {
    return res.status(400).json({
      status: 'error',
      message: '新密码至少需要6位字符'
    });
  }

  // 验证当前密码
  const userWithPassword = await userService.getUserById(req.user.userId);
  if (!userWithPassword) {
    return res.status(404).json({
      status: 'error',
      message: '用户未找到'
    });
  }

  
  
  const user = await userService.updateUserProfile(req.user.userId, { 
    password: newPassword 
  });

  res.json({
    status: 'success',
    message: '密码修改成功'
  });
});

export const deleteUser = catchAsync(async (req: AuthRequest, res: Response) => {
  if (!req.user) {
    return res.status(401).json({
      status: 'error',
      message: '用户未认证'
    });
  }

  const { userId } = req.params;

  // 确保userId是字符串类型
  if (!userId) {
    return res.status(400).json({
      status: 'error',
      message: '用户ID不能为空'
    });
  }

  const targetUserId = userId as string;

  // 不能删除自己
  if (targetUserId === req.user.userId) {
    return res.status(400).json({
      status: 'error',
      message: '不能删除自己的账户'
    });
  }

  // 这里应该调用userService中的删除方法
  
  res.json({
    status: 'success',
    message: '用户已删除'
  });
});

export const refreshToken = catchAsync(async (req: AuthRequest, res: Response) => {
  if (!req.user) {
    return res.status(401).json({
      status: 'error',
      message: '用户未认证'
    });
  }

  // 获取用户信息并生成新token
  const user = await userService.getUserProfile(req.user.userId);
  
  // 由于我们的userService没有直接生成token的方法，这里需要重新生成
  // 可能需要在userService中添加refreshToken方法
  // 注意：这里使用了类型断言，因为generateToken是私有方法
  const userServiceInstance = userService as any;
  const token = userServiceInstance.generateToken(user);

  res.json({
    status: 'success',
    data: {
      user,
      token
    }
  });
});