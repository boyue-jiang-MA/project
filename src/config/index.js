/**
 * 配置管理器
 * 重构目标: 消除所有硬编码的敏感信息和配置
 * 应用模式: 环境变量 + 默认值
 */

require('dotenv').config();

const config = {
    // 数据库配置
    database: {
        host: process.env.DB_HOST || 'localhost',
        user: process.env.DB_USER || 'root',
        password: process.env.DB_PASSWORD || '',
        name: process.env.DB_NAME || 'ecommerce',
        port: parseInt(process.env.DB_PORT || '3306'),
        poolSize: parseInt(process.env.DB_POOL_SIZE || '10')
    },

    // JWT 配置
    jwt: {
        secret: process.env.JWT_SECRET || 'please-change-this-secret',
        expiresIn: process.env.JWT_EXPIRES_IN || '24h'
    },

    // 支付配置
    payment: {
        wechat: {
            apiUrl: process.env.WECHAT_PAY_API || 'https://pay.weixin.qq.com/api',
            secret: process.env.WECHAT_PAY_SECRET || '',
            notifyUrl: process.env.WECHAT_NOTIFY_URL || ''
        },
        alipay: {
            apiUrl: process.env.ALIPAY_API || 'https://openapi.alipay.com/api',
            secret: process.env.ALIPAY_SECRET || '',
            notifyUrl: process.env.ALIPAY_NOTIFY_URL || ''
        }
    },

    // 短信配置
    sms: {
        apiUrl: process.env.SMS_API || '',
        apiKey: process.env.SMS_API_KEY || ''
    },

    // 邮件配置
    email: {
        host: process.env.EMAIL_HOST || 'smtp.internal.com',
        port: parseInt(process.env.EMAIL_PORT || '587'),
        user: process.env.EMAIL_USER || '',
        password: process.env.EMAIL_PASSWORD || ''
    },

    // 推送配置
    push: {
        apiUrl: process.env.PUSH_API || '',
        apiKey: process.env.PUSH_API_KEY || ''
    },

    // 日志配置
    logging: {
        level: process.env.LOG_LEVEL || 'INFO',
        dir: process.env.LOG_DIR || './logs'
    },

    // 加密配置
    crypto: {
        key: process.env.ENCRYPTION_KEY || '',
        iv: process.env.ENCRYPTION_IV || ''
    },

    // 服务器配置
    server: {
        port: parseInt(process.env.PORT || '3000')
    }
};

module.exports = config;
