import mongoose, { Document, Schema } from 'mongoose';

export interface ICarbonData extends Document {
  companyId: mongoose.Types.ObjectId;
  year: number;
  quarter: number;
  emissions: number; // 吨二氧化碳
  reduction: number; // 减排量
  verified: boolean;
  verifiedBy?: mongoose.Types.ObjectId;
  verifiedAt?: Date;
  createdAt: Date;
}

const carbonDataSchema = new Schema({
  companyId: {
    type: Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  year: {
    type: Number,
    required: true
  },
  quarter: {
    type: Number,
    required: true,
    min: 1,
    max: 4
  },
  emissions: {
    type: Number,
    required: true,
    min: 0
  },
  reduction: {
    type: Number,
    required: true,
    min: 0
  },
  verified: {
    type: Boolean,
    default: false
  },
  verifiedBy: {
    type: Schema.Types.ObjectId,
    ref: 'User'
  },
  verifiedAt: {
    type: Date
  }
}, {
  timestamps: true
});


carbonDataSchema.index({ companyId: 1, year: 1, quarter: 1 }, { unique: true });

export default mongoose.model<ICarbonData>('CarbonData', carbonDataSchema);