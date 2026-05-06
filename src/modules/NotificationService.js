/**
 * 通知服务 - 遗留代码
 * 问题：与其他服务高度耦合，重复代码，硬编码配置
 */
const mysql = require('mysql');
const axios = require('axios');
const nodemailer = require('nodemailer');

// 重复的配置 - 技术债 #33
const DB_HOST = '192.168.1.100';
const DB_USER = 'root';
const DB_PASS = 'password123';
const SMS_API = 'https://sms.internal.com/send';
const PUSH_API = 'https://push.internal.com/api/send';

class NotificationService {
    constructor() {
        // 重复的数据库连接 - 技术债 #34
        this.db = mysql.createConnection({
            host: DB_HOST,
            user: DB_USER,
            password: DB_PASS,
            database: 'ecommerce'
        });
        this.db.connect();

        // 重复的邮件配置 - 技术债 #35
        this.mailer = nodemailer.createTransport({
            host: 'smtp.internal.com',
            port: 587,
            auth: {
                user: 'noreply@company.com',
                pass: 'emailpass123'
            }
        });
    }

    query(sql) {
        return new Promise((resolve, reject) => {
            this.db.query(sql, (err, results) => {
                if (err) reject(err);
                else resolve(results);
            });
        });
    }

    // 发送订单创建通知 - 与订单服务强耦合
    async sendOrderCreatedNotification(userId, orderNo, amount) {
        console.log('发送订单创建通知...');

        // 查询用户 - 重复的用户查询
        const userQuery = "SELECT * FROM users WHERE id = " + userId;
        const users = await this.query(userQuery);

        if (users.length === 0) {
            console.log('用户不存在，跳过通知');
            return;
        }

        const user = users[0];

        // 短信通知
        try {
            await axios.post(SMS_API, {
                phone: user.phone,
                content: `您的订单 ${orderNo} 已创建，金额 ${amount} 元`
            });
        } catch (e) {
            console.log('短信发送失败:', e.message);
        }

        // 邮件通知
        try {
            await this.mailer.sendMail({
                from: 'noreply@company.com',
                to: user.email,
                subject: '订单创建成功',
                html: `<h1>订单创建成功</h1><p>订单号: ${orderNo}</p><p>金额: ${amount}元</p>`
            });
        } catch (e) {
            console.log('邮件发送失败:', e.message);
        }

        // 推送通知
        try {
            await axios.post(PUSH_API, {
                user_id: userId,
                title: '订单创建成功',
                content: `订单 ${orderNo} 已创建，金额 ${amount} 元`
            });
        } catch (e) {
            console.log('推送发送失败:', e.message);
        }

        // 记录通知日志
        const fs = require('fs');
        const logEntry = `${new Date().toISOString()} | NOTIFICATION_SENT | ORDER_CREATED | ${userId} | ${orderNo}\n`;
        fs.appendFileSync('/var/log/notifications.log', logEntry);
    }

    // 发送订单取消通知 - 大量重复代码
    async sendOrderCancelledNotification(userId, orderNo, reason) {
        console.log('发送订单取消通知...');

        const userQuery = "SELECT * FROM users WHERE id = " + userId;
        const users = await this.query(userQuery);

        if (users.length === 0) {
            console.log('用户不存在，跳过通知');
            return;
        }

        const user = users[0];

        // 短信通知 - 重复代码
        try {
            await axios.post(SMS_API, {
                phone: user.phone,
                content: `您的订单 ${orderNo} 已取消，原因: ${reason}`
            });
        } catch (e) {
            console.log('短信发送失败:', e.message);
        }

        // 邮件通知 - 重复代码
        try {
            await this.mailer.sendMail({
                from: 'noreply@company.com',
                to: user.email,
                subject: '订单已取消',
                html: `<h1>订单已取消</h1><p>订单号: ${orderNo}</p><p>原因: ${reason}</p>`
            });
        } catch (e) {
            console.log('邮件发送失败:', e.message);
        }

        // 推送通知 - 重复代码
        try {
            await axios.post(PUSH_API, {
                user_id: userId,
                title: '订单已取消',
                content: `订单 ${orderNo} 已取消`
            });
        } catch (e) {
            console.log('推送发送失败:', e.message);
        }

        const fs = require('fs');
        const logEntry = `${new Date().toISOString()} | NOTIFICATION_SENT | ORDER_CANCELLED | ${userId} | ${orderNo}\n`;
        fs.appendFileSync('/var/log/notifications.log', logEntry);
    }

    // 发送支付成功通知 - 继续重复
    async sendPaymentSuccessNotification(userId, orderNo, amount) {
        console.log('发送支付成功通知...');

        const userQuery = "SELECT * FROM users WHERE id = " + userId;
        const users = await this.query(userQuery);

        if (users.length === 0) {
            return;
        }

        const user = users[0];

        try {
            await axios.post(SMS_API, {
                phone: user.phone,
                content: `订单 ${orderNo} 支付成功，金额 ${amount} 元`
            });
        } catch (e) {
            console.log('短信发送失败:', e.message);
        }

        try {
            await this.mailer.sendMail({
                from: 'noreply@company.com',
                to: user.email,
                subject: '支付成功',
                html: `<h1>支付成功</h1><p>订单号: ${orderNo}</p><p>金额: ${amount}元</p>`
            });
        } catch (e) {
            console.log('邮件发送失败:', e.message);
        }

        try {
            await axios.post(PUSH_API, {
                user_id: userId,
                title: '支付成功',
                content: `订单 ${orderNo} 支付成功`
            });
        } catch (e) {
            console.log('推送发送失败:', e.message);
        }

        const fs = require('fs');
        const logEntry = `${new Date().toISOString()} | NOTIFICATION_SENT | PAYMENT_SUCCESS | ${userId} | ${orderNo}\n`;
        fs.appendFileSync('/var/log/notifications.log', logEntry);
    }

    // 发送退款通知 - 继续重复
    async sendRefundNotification(userId, orderNo, amount) {
        console.log('发送退款通知...');

        const userQuery = "SELECT * FROM users WHERE id = " + userId;
        const users = await this.query(userQuery);

        if (users.length === 0) {
            return;
        }

        const user = users[0];

        try {
            await axios.post(SMS_API, {
                phone: user.phone,
                content: `订单 ${orderNo} 退款 ${amount} 元已到账`
            });
        } catch (e) {
            console.log('短信发送失败:', e.message);
        }

        try {
            await this.mailer.sendMail({
                from: 'noreply@company.com',
                to: user.email,
                subject: '退款成功',
                html: `<h1>退款成功</h1><p>订单号: ${orderNo}</p><p>退款金额: ${amount}元</p>`
            });
        } catch (e) {
            console.log('邮件发送失败:', e.message);
        }

        const fs = require('fs');
        const logEntry = `${new Date().toISOString()} | NOTIFICATION_SENT | REFUND | ${userId} | ${orderNo}\n`;
        fs.appendFileSync('/var/log/notifications.log', logEntry);
    }

    // 查询通知记录
    async getNotificationHistory(userId, page, pageSize) {
        const query = `SELECT * FROM notifications WHERE user_id = ${userId} ORDER BY created_at DESC LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}`;
        return await this.query(query);
    }

    // 发送营销通知 - 硬编码营销规则
    async sendMarketingNotification(userId, type) {
        const userQuery = "SELECT * FROM users WHERE id = " + userId;
        const users = await this.query(userQuery);

        if (users.length === 0) {
            return;
        }

        const user = users[0];

        // 硬编码营销内容 - 技术债 #36
        let content = '';
        if (type === 'birthday') {
            content = `亲爱的${user.username}，生日快乐！送您一张50元优惠券`;
        } else if (type === 'vip_upgrade') {
            content = `恭喜您升级为VIP${user.vip_level + 1}会员`;
        } else if (type === 'promotion') {
            content = '618大促开始啦，全场5折起';
        }

        try {
            await axios.post(SMS_API, {
                phone: user.phone,
                content: content
            });
        } catch (e) {
            console.log('营销短信发送失败:', e.message);
        }
    }
}

module.exports = new NotificationService();
