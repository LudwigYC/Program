import mongoose from 'mongoose';

export const connectDatabase = async (): Promise<void> => {
  try {
    const mongoUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/carbon-trading';
    
    await mongoose.connect(mongoUri, {
      // 移除已弃用的选项
    });
    
    console.log('成功连接到MongoDB数据库');
  } catch (error) {
    console.error('数据库连接失败:', error);
    process.exit(1);
  }
};

// 连接事件监听
mongoose.connection.on('disconnected', () => {
  console.log('MongoDB连接断开');
});

mongoose.connection.on('error', (error) => {
  console.error('MongoDB连接错误:', error);
});

export default mongoose;