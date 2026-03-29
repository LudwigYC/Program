/**
 * 日志工具模块
 * 提供统一的日志记录功能
 */

import winston from 'winston';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import fs from 'fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// 确保日志目录存在
const logDir = join(__dirname, '../../logs');
if (!fs.existsSync(logDir)) {
  fs.mkdirSync(logDir, { recursive: true });
}

// 日志配置
const LOG_CONFIG = {
  level: process.env.LOG_LEVEL || 'info',
  file: join(logDir, 'blockchain-sdk.log'),
  console: process.env.LOG_CONSOLE !== 'false'
};

// 创建日志格式
const logFormat = winston.format.combine(
  winston.format.timestamp({
    format: 'YYYY-MM-DD HH:mm:ss'
  }),
  winston.format.errors({ stack: true }),
  winston.format.json()
);

// 创建控制台格式
const consoleFormat = winston.format.combine(
  winston.format.timestamp({
    format: 'YYYY-MM-DD HH:mm:ss'
  }),
  winston.format.colorize(),
  winston.format.printf(({ timestamp, level, message, module, ...meta }) => {
    let log = `${timestamp} [${level}]`;
    if (module) {
      log += ` [${module}]`;
    }
    log += `: ${message}`;
    
    if (Object.keys(meta).length > 0 && meta.stack) {
      // 如果有错误堆栈，显示堆栈
      log += `\n${meta.stack}`;
    } else if (Object.keys(meta).length > 0) {
      // 否则显示其他元数据
      log += ` - ${JSON.stringify(meta)}`;
    }
    
    return log;
  })
);

// 创建日志记录器
export const createLogger = (moduleName = 'App') => {
  const transports = [];
  
  // 控制台输出
  if (LOG_CONFIG.console) {
    transports.push(
      new winston.transports.Console({
        format: consoleFormat,
        level: LOG_CONFIG.level
      })
    );
  }
  
  // 文件输出
  if (LOG_CONFIG.file) {
    transports.push(
      new winston.transports.File({
        filename: LOG_CONFIG.file,
        format: logFormat,
        level: LOG_CONFIG.level,
        maxsize: 10485760, // 10MB
        maxFiles: 5
      })
    );
    
    // 错误日志单独文件
    transports.push(
      new winston.transports.File({
        filename: join(logDir, 'error.log'),
        format: logFormat,
        level: 'error',
        maxsize: 10485760, // 10MB
        maxFiles: 5
      })
    );
  }
  
  const logger = winston.createLogger({
    level: LOG_CONFIG.level,
    defaultMeta: { module: moduleName },
    transports,
    // 在开发环境下不处理未捕获的异常
    handleExceptions: process.env.NODE_ENV === 'production',
    handleRejections: process.env.NODE_ENV === 'production'
  });
  
  // 在生产环境添加异常处理
  if (process.env.NODE_ENV === 'production') {
    logger.exceptions.handle(
      new winston.transports.File({ 
        filename: join(logDir, 'exceptions.log') 
      })
    );
  }
  
  return logger;
};

// 默认导出
export default createLogger;