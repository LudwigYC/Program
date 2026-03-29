import User, { IUser } from '../models/User';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { AppError } from '../middleware/errorHandler';

export interface UserRegistrationData {
  username: string;
  email: string;
  password: string;
  companyName: string;
  role?: string;
}

export interface LoginCredentials {
  email: string;
  password: string;
}

export interface AuthResponse {
  user: Omit<IUser, 'password'>;
  token: string;
}

export interface JwtPayload {
  userId: string;
  username: string;
  email: string;
  role: string;
  companyName: string;
}

// 角色权限等级定义
interface RoleHierarchy {
  company: number;
  verifier: number;
  admin: number;
}

export class UserService {
  // 用户注册
  async register(userData: UserRegistrationData): Promise<AuthResponse> {
    try {
      // 检查用户是否已存在
      const existingUser = await User.findOne({
        $or: [{ email: userData.email }, { username: userData.username }]
      });

      if (existingUser) {
        if (existingUser.email === userData.email) {
          throw new AppError('邮箱已被注册');
        }
        if (existingUser.username === userData.username) {
          throw new AppError('用户名已被使用');
        }
      }

      // 加密密码
      const salt = await bcrypt.genSalt(12);
      const hashedPassword = await bcrypt.hash(userData.password, salt);

      const user = new User({
        ...userData,
        password: hashedPassword
      });

      await user.save();

      // 生成JWT令牌
      const token = this.generateToken(user);

      // 移除密码字段
      const userWithoutPassword = user.toObject();
      delete (userWithoutPassword as any).password;

      return { user: userWithoutPassword, token };
    } catch (error: any) {
      if (error instanceof AppError) {
        throw error;
      }
      throw new AppError(`注册失败: ${error.message}`);
    }
  }

  // 用户登录
  async login(credentials: LoginCredentials): Promise<AuthResponse> {
    try {
      const user = await User.findOne({ email: credentials.email });
      if (!user) {
        throw new AppError('邮箱或密码错误', 401);
      }

      const isPasswordValid = await bcrypt.compare(credentials.password, user.password);
      if (!isPasswordValid) {
        throw new AppError('邮箱或密码错误', 401);
      }

      const token = this.generateToken(user);

      // 移除密码字段
      const userWithoutPassword = user.toObject();
      delete (userWithoutPassword as any).password;

      return { user: userWithoutPassword, token };
    } catch (error: any) {
      if (error instanceof AppError) {
        throw error;
      }
      throw new AppError(`登录失败: ${error.message}`);
    }
  }

  // 生成JWT令牌
  private generateToken(user: IUser): string {
    const payload: JwtPayload = {
      userId: user._id.toString(),
      username: user.username,
      email: user.email,
      role: user.role,
      companyName: user.companyName
    };

    const secret = process.env.JWT_SECRET || 'carbon-trading-secret-key-2024';
    const expiresIn = process.env.JWT_EXPIRES_IN || '7d';

    // 修复JWT签名调用 - 处理新的类型定义
    // 方案1: 使用类型断言
    const options = { expiresIn } as jwt.SignOptions;
    
    // 方案2: 或者直接传递，不使用中间变量
    // return jwt.sign(payload, secret, { expiresIn } as jwt.SignOptions);
    
    return jwt.sign(payload, secret, options);
  }

  // 获取用户资料
  async getUserProfile(userId: string): Promise<Omit<IUser, 'password'>> {
    try {
      const user = await User.findById(userId).select('-password');
      if (!user) {
        throw new AppError('用户未找到', 404);
      }
      return user.toObject();
    } catch (error: any) {
      if (error instanceof AppError) {
        throw error;
      }
      throw new AppError(`获取用户资料失败: ${error.message}`);
    }
  }

  // 更新用户资料
  async updateUserProfile(userId: string, updateData: Partial<IUser>): Promise<Omit<IUser, 'password'>> {
    try {
      // 如果更新密码，需要加密
      if (updateData.password) {
        const salt = await bcrypt.genSalt(12);
        updateData.password = await bcrypt.hash(updateData.password, salt);
      }

      const user = await User.findByIdAndUpdate(
        userId,
        { $set: updateData },
        { new: true, runValidators: true }
      ).select('-password');

      if (!user) {
        throw new AppError('用户未找到', 404);
      }

      return user.toObject();
    } catch (error: any) {
      if (error instanceof AppError) {
        throw error;
      }
      throw new AppError(`更新用户资料失败: ${error.message}`);
    }
  }

  // 获取所有用户（管理员）
  async getAllUsers(): Promise<Omit<IUser, 'password'>[]> {
    try {
      const users = await User.find().select('-password');
      return users.map(user => user.toObject());
    } catch (error: any) {
      throw new AppError(`获取用户列表失败: ${error.message}`);
    }
  }

  // 获取用户碳积分余额
  async getUserCarbonCredits(userId: string): Promise<number> {
    try {
      const user = await User.findById(userId).select('carbonCredits');
      if (!user) {
        throw new AppError('用户未找到', 404);
      }
      return user.carbonCredits;
    } catch (error: any) {
      if (error instanceof AppError) {
        throw error;
      }
      throw new AppError(`获取碳积分余额失败: ${error.message}`);
    }
  }

  // 验证JWT令牌
  async verifyToken(token: string): Promise<JwtPayload> {
    try {
      const secret = process.env.JWT_SECRET || 'carbon-trading-secret-key-2024';
      return jwt.verify(token, secret) as JwtPayload;
    } catch (error: any) {
      throw new AppError('令牌无效', 401);
    }
  }

  // 根据ID获取用户（不包含密码）
  async getUserById(userId: string): Promise<Omit<IUser, 'password'> | null> {
    try {
      const user = await User.findById(userId).select('-password');
      return user ? user.toObject() : null;
    } catch (error: any) {
      throw new AppError(`获取用户信息失败: ${error.message}`);
    }
  }

  // 检查用户权限
  async checkUserPermission(userId: string, requiredRole?: string): Promise<boolean> {
    try {
      const user = await User.findById(userId).select('role');
      if (!user) {
        return false;
      }
      
      if (!requiredRole) {
        return true;
      }
      
      // 定义角色权限等级
      const roleHierarchy: RoleHierarchy = {
        'company': 1,
        'verifier': 2,
        'admin': 3
      };
      
      // 使用类型断言确保安全访问
      const userRoleLevel = roleHierarchy[user.role as keyof RoleHierarchy];
      const requiredRoleLevel = roleHierarchy[requiredRole as keyof RoleHierarchy];
      
      if (userRoleLevel === undefined || requiredRoleLevel === undefined) {
        return false;
      }
      
      return userRoleLevel >= requiredRoleLevel;
    } catch (error) {
      return false;
    }
  }
}

export default new UserService();