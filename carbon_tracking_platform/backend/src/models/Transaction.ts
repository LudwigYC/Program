import mongoose, { Document, Schema } from 'mongoose';

export interface ITransaction extends Document {
  fromCompany: mongoose.Types.ObjectId;
  toCompany: mongoose.Types.ObjectId;
  amount: number;
  price: number;
  status: 'pending' | 'completed' | 'failed' | 'on-chain';
  txHash?: string;
  blockchainConfirmed: boolean;
  createdAt: Date;
  completedAt?: Date;
}

const transactionSchema = new Schema({
  fromCompany: {
    type: Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  toCompany: {
    type: Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  amount: {
    type: Number,
    required: true,
    min: 0.001
  },
  price: {
    type: Number,
    required: true,
    min: 0
  },
  status: {
    type: String,
    enum: ['pending', 'completed', 'failed', 'on-chain'],
    default: 'pending'
  },
  txHash: {
    type: String
  },
  blockchainConfirmed: {
    type: Boolean,
    default: false
  },
  completedAt: {
    type: Date
  }
}, {
  timestamps: true
});

// 索引
transactionSchema.index({ fromCompany: 1, status: 1 });
transactionSchema.index({ toCompany: 1, status: 1 });
transactionSchema.index({ txHash: 1 });

export default mongoose.model<ITransaction>('Transaction', transactionSchema);