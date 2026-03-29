import mongoose, { Document, Schema } from 'mongoose';

export interface IUser extends Document {
  username: string;
  email: string;
  password: string;
  companyName: string;
  role: 'admin' | 'company' | 'verifier';
  carbonCredits: number;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema({
  username: {
    type: String,
    required: true,
    unique: true,
    trim: true
  },
  email: {
    type: String,
    required: true,
    unique: true,
    trim: true,
    lowercase: true
  },
  password: {
    type: String,
    required: true,
    minlength: 6
  },
  companyName: {
    type: String,
    required: true
  },
  role: {
    type: String,
    enum: ['admin', 'company', 'verifier'],
    default: 'company'
  },
  carbonCredits: {
    type: Number,
    default: 0
  }
}, {
  timestamps: true
});

// 索引
userSchema.index({ email: 1 });
userSchema.index({ companyName: 1 });

export default mongoose.model<IUser>('User', userSchema);