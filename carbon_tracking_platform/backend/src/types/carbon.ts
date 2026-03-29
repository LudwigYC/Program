/**
 * 碳数据相关类型定义
 */

export interface CarbonData {
  id: number;
  userId: number;
  emissionType: EmissionType;
  amount: number;
  description: string;
  location: string;
  timestamp: Date;
  verified: boolean;
  verifierId?: number;
  verifiedAt?: Date;
  blockchainTxHash?: string;
  createdAt: Date;
  updatedAt: Date;
}

export enum EmissionType {
  TRANSPORTATION = 'transportation',
  ENERGY = 'energy',
  MANUFACTURING = 'manufacturing',
  AGRICULTURE = 'agriculture',
  CONSTRUCTION = 'construction',
  OTHER = 'other'
}

export interface CreateCarbonDataRequest {
  emissionType: EmissionType;
  amount: number;
  description: string;
  location: string;
  timestamp?: Date;
}

export interface UpdateCarbonDataRequest {
  emissionType?: EmissionType;
  amount?: number;
  description?: string;
  location?: string;
}

export interface CarbonStats {
  totalEmissions: number;
  averageDailyEmissions: number;
  emissionsByType: Record<EmissionType, number>;
  verifiedCount: number;
  pendingVerification: number;
}

export interface CarbonFootprintSummary {
  userId: number;
  totalEmissions: number;
  carbonRating: string;
  lastUpdated: Date;
  emissionsByType: Record<EmissionType, number>;
}

export interface VerificationRequest {
  verifierId: number;
  verifiedAt: Date;
}