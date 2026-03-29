# 生产环境Dockerfile
FROM node:18-alpine AS builder

# 安装构建依赖
RUN apk add --no-cache python3 make g++

# 设置工作目录
WORKDIR /app

# 复制package文件
COPY package*.json ./
COPY tsconfig.json ./

# 安装依赖
RUN npm ci --only=production && npm cache clean --force

# 复制源代码
COPY src/ ./src/

# 构建应用
RUN npm run build

# 生产运行阶段
FROM node:18-alpine AS runtime

# 安装运行时依赖
RUN apk add --no-cache tini

# 设置Tini为入口点
ENTRYPOINT ["/sbin/tini", "--"]

# 创建应用用户
RUN addgroup -g 1001 -S nodejs && \
    adduser -S carbonapp -u 1001

# 设置工作目录
WORKDIR /app

# 复制构建产物和node_modules
COPY --from=builder --chown=carbonapp:nodejs /app/dist ./dist
COPY --from=builder --chown=carbonapp:nodejs /app/node_modules ./node_modules
COPY --from=builder --chown=carbonapp:nodejs /app/package.json ./

# 创建日志目录
RUN mkdir -p /app/logs && chown carbonapp:nodejs /app/logs

# 切换为非root用户
USER carbonapp

# 健康检查
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD node dist/scripts/healthcheck.js

# 暴露端口
EXPOSE 3001

# 设置环境变量
ENV NODE_ENV=production
ENV PORT=3001

# 启动应用
CMD ["node", "dist/server.js"]