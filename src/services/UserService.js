/**
 * 用户服务 - 重构后
 * 重构前: 184 行，SQL注入、跨模块查询
 * 重构后: ~80 行，仅用户核心逻辑
 */

const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const config = require('../config');
const UserRepository = require('../repositories/UserRepository');
const Logger = require('../core/Logger');
const { ValidationError, NotFoundError, UnauthorizedError } = require('../core/ErrorHandler');

class UserService {
    constructor({ notificationManager }) {
        this.notificationManager = notificationManager;
        this.logger = new Logger('UserService');
    }

    async register(username, password, email, phone) {
        this.logger.info('开始用户注册', { username });

        // 检查用户名唯一性
        if (await UserRepository.findByUsername(username)) {
            throw new ValidationError('用户名已存在');
        }

        // 检查邮箱唯一性
        if (await UserRepository.findByEmail(email)) {
            throw new ValidationError('邮箱已被注册');
        }

        // 密码加密
        const hashedPassword = await bcrypt.hash(password, 10);

        // 创建用户
        const userId = await UserRepository.create({
            username,
            password: hashedPassword,
            email,
            phone,
            status: 'active',
            vip_level: 0,
            created_at: new Date()
        });

        // 发送欢迎通知
        await this.notificationManager.send(userId, 'welcome', { username });

        this.logger.info('用户注册成功', { userId, username });

        return { userId, username, email };
    }

    async login(username, password) {
        this.logger.info('用户登录', { username });

        const user = await UserRepository.findByUsername(username);
        if (!user) {
            throw new UnauthorizedError('用户名或密码错误');
        }

        if (user.status !== 'active') {
            throw new UnauthorizedError('账户已被冻结');
        }

        const validPassword = await bcrypt.compare(password, user.password);
        if (!validPassword) {
            throw new UnauthorizedError('用户名或密码错误');
        }

        // 生成 JWT
        const token = jwt.sign(
            { userId: user.id, username: user.username, vip_level: user.vip_level },
            config.jwt.secret,
            { expiresIn: config.jwt.expiresIn }
        );

        // 更新最后登录时间
        await UserRepository.updateLastLogin(user.id);

        this.logger.info('登录成功', { userId: user.id });

        return {
            token,
            user: { id: user.id, username: user.username, email: user.email }
        };
    }

    async getProfile(userId) {
        const user = await UserRepository.getProfile(userId);
        if (!user) {
            throw new NotFoundError('用户', userId);
        }
        return user;
    }

    async updateProfile(userId, data) {
        // 验证用户存在
        await this._validateUser(userId);

        // 过滤允许更新的字段
        const allowedFields = ['email', 'phone', 'address'];
        const updateData = {};
        for (const field of allowedFields) {
            if (data[field] !== undefined) {
                updateData[field] = field === 'address' ? JSON.stringify(data[field]) : data[field];
            }
        }

        if (Object.keys(updateData).length === 0) {
            throw new ValidationError('没有要更新的数据');
        }

        await UserRepository.update(userId, updateData);

        return { success: true };
    }

    async changePassword(userId, oldPassword, newPassword) {
        const user = await UserRepository.findById(userId);
        if (!user) {
            throw new NotFoundError('用户', userId);
        }

        const validPassword = await bcrypt.compare(oldPassword, user.password);
        if (!validPassword) {
            throw new ValidationError('原密码错误');
        }

        const hashedPassword = await bcrypt.hash(newPassword, 10);
        await UserRepository.update(userId, { password: hashedPassword });

        return { success: true };
    }

    async _validateUser(userId) {
        const user = await UserRepository.getProfile(userId);
        if (!user) {
            throw new NotFoundError('用户', userId);
        }
        return user;
    }
}

module.exports = UserService;
