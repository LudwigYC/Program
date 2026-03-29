import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { errorHandler } from './middleware/errorHandler';
import carbonRoutes from './routes/carbonRoutes';
import tradingRoutes from './routes/tradingRoutes';
import userRoutes from './routes/userRoutes';

const app = express();

// 中间件
app.use(helmet());
app.use(cors());
app.use(morgan('combined'));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// 路由
app.use('/api/carbon', carbonRoutes);
app.use('/api/trading', tradingRoutes);
app.use('/api/users', userRoutes);

// 健康检查
app.get('/health', (req, res) => {
  res.status(200).json({
    status: 'success',
    message: 'API网关服务运行正常',
    timestamp: new Date().toISOString()
  });
});

// 错误处理中间件
app.use(errorHandler);

// 404处理
app.use('*', (req, res) => {
  res.status(404).json({
    status: 'error',
    message: `路由 ${req.originalUrl} 未找到`
  });
});

export default app;