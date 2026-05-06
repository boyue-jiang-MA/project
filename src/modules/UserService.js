/**
 * 用户服务 - 遗留代码
 * 问题：与OrderService高度耦合，重复的数据库访问模式，混合职责
 */
const mysql = require('mysql');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const axios = require('axios');

// 重复的配置 - 技术债 #19
const DB_HOST = '192.168.1.100';
const DB_USER = 'root';
const DB_PASS = 'password123';
const JWT_SECRET = 'my_secret_key_123';
const SMS_API = 'https://sms.internal.com/send';

class UserService {
    constructor() {
        // 重复的数据库连接代码 - 技术债 #20
        this.db = mysql.createConnection({
            host: DB_HOST,
            user: DB_USER,
            password: DB_PASS,
            database: 'ecommerce'
        });
        this.db.connect();
    }

    // 重复的Promise包装器 - 技术债 #21
    query(sql) {
        return new Promise((resolve, reject) => {
            this.db.query(sql, (err, results) => {
                if (err) reject(err);
                else resolve(results);
            });
        });
    }

    async register(username, password, email, phone) {
        console.log('开始用户注册...');
        console.log('时间:', new Date().toISOString());

        // 检查用户名是否存在 - SQL注入风险
        const checkQuery = "SELECT * FROM users WHERE username = '" + username + "'";
        const existing = await this.query(checkQuery);

        if (existing.length > 0) {
            throw new Error('用户名已存在');
        }

        // 检查邮箱
        const emailQuery = "SELECT * FROM users WHERE email = '" + email + "'";
        const emailExists = await this.query(emailQuery);

        if (emailExists.length > 0) {
            throw new Error('邮箱已被注册');
        }

        // 密码加密
        const hashedPassword = await bcrypt.hash(password, 10);

        // 创建用户
        const insertQuery = `INSERT INTO users (username, password, email, phone, status, vip_level, created_at)
            VALUES ('${username}', '${hashedPassword}', '${email}', '${phone}', 'active', 0, NOW())`;

        const result = await this.query(insertQuery);
        const userId = result.insertId;

        // 发送欢迎短信 - 与注册强耦合
        try {
            await axios.post(SMS_API, {
                phone: phone,
                content: `欢迎注册，${username}！`
            });
        } catch (e) {
            console.log('欢迎短信发送失败:', e.message);
        }

        // 记录日志 - 重复的日志写入模式
        const fs = require('fs');
        const logEntry = `${new Date().toISOString()} | USER_REGISTERED | ${userId} | ${username}\n`;
        fs.appendFileSync('/var/log/users.log', logEntry);

        return { userId, username, email };
    }

    async login(username, password) {
        console.log('开始用户登录...');

        // SQL注入风险
        const query = "SELECT * FROM users WHERE username = '" + username + "'";
        const users = await this.query(query);

        if (users.length === 0) {
            throw new Error('用户名或密码错误');
        }

        const user = users[0];

        if (user.status !== 'active') {
            throw new Error('账户已被冻结');
        }

        const validPassword = await bcrypt.compare(password, user.password);
        if (!validPassword) {
            throw new Error('用户名或密码错误');
        }

        // 生成JWT - 硬编码密钥
        const token = jwt.sign(
            { userId: user.id, username: user.username, vip_level: user.vip_level },
            JWT_SECRET,
            { expiresIn: '24h' }
        );

        // 更新最后登录时间
        const updateQuery = `UPDATE users SET last_login = NOW() WHERE id = ${user.id}`;
        await this.query(updateQuery);

        // 记录登录日志
        const fs = require('fs');
        const logEntry = `${new Date().toISOString()} | USER_LOGIN | ${user.id} | ${username}\n`;
        fs.appendFileSync('/var/log/users.log', logEntry);

        return { token, user: { id: user.id, username: user.username, email: user.email } };
    }

    async getUserProfile(userId) {
        const query = "SELECT id, username, email, phone, vip_level, status, created_at FROM users WHERE id = " + userId;
        const users = await this.query(query);

        if (users.length === 0) {
            throw new Error('用户不存在');
        }

        // 查询用户订单 - 与OrderService的表直接耦合
        const orderQuery = "SELECT * FROM orders WHERE user_id = " + userId + " ORDER BY created_at DESC LIMIT 10";
        const orders = await this.query(orderQuery);

        const user = users[0];
        user.recentOrders = orders;

        return user;
    }

    async updateProfile(userId, data) {
        // 动态SQL拼接 - SQL注入风险
        let updateParts = [];
        if (data.email) updateParts.push(`email = '${data.email}'`);
        if (data.phone) updateParts.push(`phone = '${data.phone}'`);
        if (data.address) updateParts.push(`address = '${JSON.stringify(data.address)}'`);

        if (updateParts.length === 0) {
            throw new Error('没有要更新的数据');
        }

        const query = `UPDATE users SET ${updateParts.join(', ')} WHERE id = ${userId}`;
        await this.query(query);

        return { success: true };
    }

    async changePassword(userId, oldPassword, newPassword) {
        const query = "SELECT * FROM users WHERE id = " + userId;
        const users = await this.query(query);

        if (users.length === 0) {
            throw new Error('用户不存在');
        }

        const validPassword = await bcrypt.compare(oldPassword, users[0].password);
        if (!validPassword) {
            throw new Error('原密码错误');
        }

        const hashedPassword = await bcrypt.hash(newPassword, 10);
        const updateQuery = `UPDATE users SET password = '${hashedPassword}' WHERE id = ${userId}`;
        await this.query(updateQuery);

        return { success: true };
    }
}

module.exports = new UserService();
