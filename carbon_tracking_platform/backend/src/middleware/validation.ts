import { Request, Response, NextFunction } from 'express';
import Joi from 'joi';
import { AppError } from './errorHandler';

// 验证中间件工厂函数
export const validate = (schema: {
  body?: Joi.ObjectSchema;
  params?: Joi.ObjectSchema;
  query?: Joi.ObjectSchema;
}) => {
  return (req: Request, res: Response, next: NextFunction) => {
    const errors: string[] = [];

    // 验证请求体
    if (schema.body) {
      const { error } = schema.body.validate(req.body, { abortEarly: false });
      if (error) {
        errors.push(`请求体: ${error.details.map(detail => detail.message).join(', ')}`);
      }
    }

    // 验证路由参数
    if (schema.params) {
      const { error } = schema.params.validate(req.params, { abortEarly: false });
      if (error) {
        errors.push(`路由参数: ${error.details.map(detail => detail.message).join(', ')}`);
      }
    }

    // 验证查询参数
    if (schema.query) {
      const { error } = schema.query.validate(req.query, { abortEarly: false });
      if (error) {
        errors.push(`查询参数: ${error.details.map(detail => detail.message).join(', ')}`);
      }
    }

    if (errors.length > 0) {
      const error = new AppError(`数据验证失败: ${errors.join('; ')}`);
      error.statusCode = 400;
      return next(error);
    }

    next();
  };
};

// 常用验证模式
export const validationPatterns = {
  objectId: Joi.string().hex().length(24).message('无效的ID格式'),
  email: Joi.string().email().message('无效的邮箱格式'),
  password: Joi.string().min(6).message('密码至少6位字符'),
  positiveNumber: Joi.number().positive().message('必须为正数'),
  nonNegativeNumber: Joi.number().min(0).message('不能为负数')
};

// 特定验证模式
export const carbonDataSchema = Joi.object({
  year: Joi.number().integer().min(2000).max(2100).required(),
  quarter: Joi.number().integer().min(1).max(4).required(),
  emissions: validationPatterns.nonNegativeNumber.required(),
  reduction: validationPatterns.nonNegativeNumber.required()
});

export const transactionSchema = Joi.object({
  toCompany: validationPatterns.objectId.required(),
  amount: validationPatterns.positiveNumber.required(),
  price: validationPatterns.nonNegativeNumber.required()
});

export const userRegistrationSchema = Joi.object({
  username: Joi.string().alphanum().min(3).max(30).required(),
  email: validationPatterns.email.required(),
  password: validationPatterns.password.required(),
  companyName: Joi.string().min(2).max(100).required(),
  role: Joi.string().valid('admin', 'company', 'verifier').default('company')
});

export const userLoginSchema = Joi.object({
  email: validationPatterns.email.required(),
  password: Joi.string().required()
});

// 碳数据ID验证模式
export const carbonDataIdSchema = Joi.object({
  carbonDataId: validationPatterns.objectId.required()
});

// 交易ID验证模式
export const transactionIdSchema = Joi.object({
  transactionId: validationPatterns.objectId.required()
});

// 用户ID验证模式
export const userIdSchema = Joi.object({
  userId: validationPatterns.objectId.required()
});

// 碳数据查询参数验证
export const carbonDataQuerySchema = Joi.object({
  year: Joi.number().integer().min(2000).max(2100),
  quarter: Joi.number().integer().min(1).max(4),
  companyId: validationPatterns.objectId
});

// 碳数据更新验证
export const carbonDataUpdateSchema = Joi.object({
  emissions: validationPatterns.nonNegativeNumber,
  reduction: validationPatterns.nonNegativeNumber
}).min(1); // 至少更新一个字段