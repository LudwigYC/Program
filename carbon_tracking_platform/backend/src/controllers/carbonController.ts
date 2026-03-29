import { Response } from 'express';
import { AuthRequest } from '../middleware/auth';
import { catchAsync } from '../middleware/errorHandler';
import carbonService from '../services/carbonService';

export const submitCarbonData = catchAsync(async (req: AuthRequest, res: Response) => {
  if (!req.user) {
    return res.status(401).json({
      status: 'error',
      message: '用户未认证'
    });
  }

  const carbonData = await carbonService.submitCarbonData(
    req.user.userId,
    req.body
  );

  res.status(201).json({
    status: 'success',
    data: carbonData
  });
});

export const getMyCarbonData = catchAsync(async (req: AuthRequest, res: Response) => {
  if (!req.user) {
    return res.status(401).json({
      status: 'error',
      message: '用户未认证'
    });
  }

  const { year, quarter } = req.query;
  
  // 修复类型问题：创建明确的filters对象
  const filters: { year?: number; quarter?: number } = {};
  
  if (year) {
    filters.year = parseInt(year as string);
  }
  if (quarter) {
    filters.quarter = parseInt(quarter as string);
  }

  const carbonData = await carbonService.getCompanyCarbonData(
    req.user.userId,
    filters
  );

  res.json({
    status: 'success',
    data: carbonData
  });
});

export const verifyCarbonData = catchAsync(async (req: AuthRequest, res: Response) => {
  if (!req.user) {
    return res.status(401).json({
      status: 'error',
      message: '用户未认证'
    });
  }

  const { carbonDataId } = req.params;
  
  // 确保carbonDataId是字符串类型
  const dataId = carbonDataId as string;
  const userId = req.user.userId;

  const verifiedData = await carbonService.verifyCarbonData(dataId, userId);

  res.json({
    status: 'success',
    data: verifiedData
  });
});

export const getPendingVerification = catchAsync(async (req: AuthRequest, res: Response) => {
  if (!req.user) {
    return res.status(401).json({
      status: 'error',
      message: '用户未认证'
    });
  }

  const pendingData = await carbonService.getPendingVerification();

  res.json({
    status: 'success',
    data: pendingData
  });
});

export const getAllCarbonData = catchAsync(async (req: AuthRequest, res: Response) => {
  if (!req.user) {
    return res.status(401).json({
      status: 'error',
      message: '用户未认证'
    });
  }

  const { companyId, year, verified } = req.query;
  
  // 修复类型问题：创建明确的filters对象
  const filters: { 
    companyId?: string; 
    year?: number; 
    verified?: boolean 
  } = {};
  
  if (companyId) {
    filters.companyId = companyId as string;
  }
  if (year) {
    filters.year = parseInt(year as string);
  }
  if (verified !== undefined) {
    filters.verified = verified === 'true';
  }

  const carbonData = await carbonService.getAllCarbonData(filters);

  res.json({
    status: 'success',
    data: carbonData
  });
});

export const getCompanyCarbonCredits = catchAsync(async (req: AuthRequest, res: Response) => {
  if (!req.user) {
    return res.status(401).json({
      status: 'error',
      message: '用户未认证'
    });
  }

  const carbonCredits = await carbonService.getCompanyCarbonCredits(req.user.userId);

  res.json({
    status: 'success',
    data: { carbonCredits }
  });
});