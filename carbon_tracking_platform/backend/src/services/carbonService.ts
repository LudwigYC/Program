import CarbonData, { ICarbonData } from '../models/CarbonData';
import User, { IUser } from '../models/User';
import { AppError } from '../middleware/errorHandler';

export class CarbonService {
  // 提交碳数据
  async submitCarbonData(companyId: string, data: {
    year: number;
    quarter: number;
    emissions: number;
    reduction: number;
  }): Promise<ICarbonData> {
    // 检查是否已存在相同季度的数据
    const existingData = await CarbonData.findOne({
      companyId,
      year: data.year,
      quarter: data.quarter
    });

    if (existingData) {
      throw new AppError(`该季度(${data.year}年Q${data.quarter})的数据已存在`);
    }

    const carbonData = new CarbonData({
      ...data,
      companyId
    });

    return await carbonData.save();
  }

  // 获取公司碳数据 - 更新参数类型
  async getCompanyCarbonData(
    companyId: string, 
    filters?: { year?: number; quarter?: number; }
  ) {
    const query: any = { companyId };
    
    if (filters?.year) query.year = filters.year;
    if (filters?.quarter) query.quarter = filters.quarter;

    return await CarbonData.find(query)
      .sort({ year: -1, quarter: -1 })
      .populate('verifiedBy', 'username companyName');
  }

  // 验证碳数据
  async verifyCarbonData(carbonDataId: string, verifierId: string): Promise<ICarbonData> {
    const carbonData = await CarbonData.findById(carbonDataId);
    
    if (!carbonData) {
      throw new AppError('碳数据未找到', 404);
    }

    if (carbonData.verified) {
      throw new AppError('该碳数据已被验证');
    }

    carbonData.verified = true;
    carbonData.verifiedBy = verifierId as any;
    carbonData.verifiedAt = new Date();

    // 如果减排量大于0，为公司增加碳积分
    if (carbonData.reduction > 0) {
      await User.findByIdAndUpdate(
        carbonData.companyId,
        { $inc: { carbonCredits: carbonData.reduction } }
      );
    }

    return await carbonData.save();
  }

  // 获取待验证的碳数据
  async getPendingVerification() {
    return await CarbonData.find({ verified: false })
      .populate('companyId', 'companyName username')
      .sort({ createdAt: 1 });
  }

  // 获取所有碳数据（管理员）- 更新参数类型
  async getAllCarbonData(filters?: {
    companyId?: string;
    year?: number;
    verified?: boolean;
  }) {
    const query: any = {};
    
    if (filters?.companyId) query.companyId = filters.companyId;
    if (filters?.year) query.year = filters.year;
    if (filters?.verified !== undefined) query.verified = filters.verified;

    return await CarbonData.find(query)
      .populate('companyId', 'companyName username')
      .populate('verifiedBy', 'username companyName')
      .sort({ year: -1, quarter: -1, createdAt: -1 });
  }

  // 获取公司碳积分余额
  async getCompanyCarbonCredits(companyId: string): Promise<number> {
    const user = await User.findById(companyId).select('carbonCredits');
    if (!user) {
      throw new AppError('公司未找到', 404);
    }
    return user.carbonCredits;
  }
}

export default new CarbonService();