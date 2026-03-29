/**
 * 用户相关类型定义
 */

export interface User {
  id: number;
  email: string;
  password: string;
  name: string;
  role: UserRole;
  walletAddress?: string;
  carbonBalance: number;
  createdAt: Date;
  updatedAt: Date;
  lastLoginAt?: Date;
  isActive: boolean;
}

export enum UserRole {
  USER = 'user',
  VERIFIER = 'verifier',
  ADMIN = 'admin'
}

export interface CreateUserRequest {
  email: string;
  password: string;
  name: string;
  role?: UserRole;
  walletAddress?: string;
}

export interface UpdateUserRequest {
  name?: string;
  walletAddress?: string;
  isActive?: boolean;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface AuthResponse {
  user: Omit<User, 'password'>;
  token: string;
  expiresIn: number;
}

export interface UserStats {
  totalUsers: number;
  activeUsers: number;
  verifiers: number;
  admins: number;
}

export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
}