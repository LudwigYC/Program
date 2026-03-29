import app from './app';
import { connectDatabase } from './config/database';

const PORT = process.env.PORT || 3000;

// 启动服务器
const startServer = async () => {
  try {
    // 连接数据库
    await connectDatabase();
    
    app.listen(PORT, () => {
      console.log(`API网关服务器运行在端口 ${PORT}`);
      console.log(`环境: ${process.env.NODE_ENV || 'development'}`);
    });
  } catch (error) {
    console.error('启动服务器失败:', error);
    process.exit(1);
  }
};

startServer();