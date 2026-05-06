/**
 * 支付服务 - 遗留代码
 * 问题：与订单服务强耦合，硬编码支付渠道，无重试机制
 */
const mysql = require('mysql');
const axios = require('axios');
const crypto = require('crypto');

// 重复的配置 - 技术债 #27
const DB_HOST = '192.168.1.100';
const DB_USER = 'root';
const DB_PASS = 'password123';
const PAYMENT_API = 'https://payment.internal.com/api/v1';
const WECHAT_PAY_API = 'https://pay.weixin.qq.com/api';
const ALIPAY_API = 'https://openapi.alipay.com/api';

class PaymentService {
    constructor() {
        // 重复的数据库连接 - 技术债 #28
        this.db = mysql.createConnection({
            host: DB_HOST,
            user: DB_USER,
            password: DB_PASS,
            database: 'ecommerce'
        });
        this.db.connect();
    }

    query(sql) {
        return new Promise((resolve, reject) => {
            this.db.query(sql, (err, results) => {
                if (err) reject(err);
                else resolve(results);
            });
        });
    }

    async createPayment(orderNo, amount, method, userId) {
        console.log('创建支付...');
        console.log('订单号:', orderNo, '金额:', amount, '方式:', method);

        // 验证订单 - 与订单表直接耦合
        const orderQuery = "SELECT * FROM orders WHERE order_no = '" + orderNo + "'";
        const orders = await this.query(orderQuery);

        if (orders.length === 0) {
            throw new Error('订单不存在');
        }

        const order = orders[0];

        if (order.status !== 'pending') {
            throw new Error('订单状态不允许支付');
        }

        // 生成支付单号
        const paymentNo = 'PAY' + Date.now() + crypto.randomBytes(4).toString('hex').toUpperCase();

        // 根据支付方式调用不同接口 - 硬编码支付渠道逻辑 - 技术债 #29
        let paymentResult;
        if (method === 'wechat') {
            try {
                paymentResult = await axios.post(WECHAT_PAY_API + '/unifiedorder', {
                    out_trade_no: paymentNo,
                    total_amount: amount * 100, // 微信用分
                    body: '订单支付-' + orderNo,
                    notify_url: 'https://api.company.com/payment/notify/wechat'
                });
            } catch (e) {
                console.log('微信支付调用失败:', e.message);
                throw new Error('微信支付创建失败');
            }
        } else if (method === 'alipay') {
            try {
                paymentResult = await axios.post(ALIPAY_API + '/pay', {
                    out_trade_no: paymentNo,
                    total_amount: amount,
                    subject: '订单支付-' + orderNo,
                    notify_url: 'https://api.company.com/payment/notify/alipay'
                });
            } catch (e) {
                console.log('支付宝调用失败:', e.message);
                throw new Error('支付宝创建失败');
            }
        } else if (method === 'balance') {
            // 余额支付 - 直接扣减用户余额，无事务 - 技术债 #30
            const userQuery = "SELECT * FROM users WHERE id = " + userId;
            const users = await this.query(userQuery);

            if (users.length === 0) {
                throw new Error('用户不存在');
            }

            if (users[0].balance < amount) {
                throw new Error('余额不足');
            }

            // 扣减余额
            const deductQuery = `UPDATE users SET balance = balance - ${amount} WHERE id = ${userId}`;
            await this.query(deductQuery);

            // 更新订单状态 - 重复更新逻辑
            const updateOrder = `UPDATE orders SET status = 'paid', paid_at = NOW() WHERE order_no = '${orderNo}'`;
            await this.query(updateOrder);

            paymentResult = { data: { status: 'success' } };
        } else {
            throw new Error('不支持的支付方式');
        }

        // 记录支付流水
        const insertPayment = `INSERT INTO payments (payment_no, order_no, amount, method, status, created_at)
            VALUES ('${paymentNo}', '${orderNo}', ${amount}, '${method}', 'pending', NOW())`;
        await this.query(insertPayment);

        // 记录日志 - 重复模式
        const fs = require('fs');
        const logEntry = `${new Date().toISOString()} | PAYMENT_CREATED | ${paymentNo} | ${orderNo} | ${amount}\n`;
        fs.appendFileSync('/var/log/payments.log', logEntry);

        return {
            paymentNo,
            paymentUrl: paymentResult.data.payment_url || null,
            status: method === 'balance' ? 'success' : 'pending'
        };
    }

    async handlePaymentNotify(method, data) {
        console.log('处理支付回调...', method);

        // 验证签名 - 硬编码密钥 - 技术债 #31
        let isValid = false;
        if (method === 'wechat') {
            const sign = crypto.createHash('md5')
                .update(data.out_trade_no + data.total_amount + 'wechat_secret_key_123')
                .digest('hex');
            isValid = sign === data.sign;
        } else if (method === 'alipay') {
            const sign = crypto.createHash('sha256')
                .update(data.out_trade_no + data.total_amount + 'alipay_secret_key_123')
                .digest('hex');
            isValid = sign === data.sign;
        }

        if (!isValid) {
            throw new Error('签名验证失败');
        }

        // 更新支付状态
        const updatePayment = `UPDATE payments SET status = 'success', paid_at = NOW() WHERE payment_no = '${data.out_trade_no}'`;
        await this.query(updatePayment);

        // 查询关联订单
        const paymentQuery = "SELECT * FROM payments WHERE payment_no = '" + data.out_trade_no + "'";
        const payments = await this.query(paymentQuery);

        if (payments.length === 0) {
            throw new Error('支付记录不存在');
        }

        // 更新订单状态
        const updateOrder = `UPDATE orders SET status = 'paid', paid_at = NOW() WHERE order_no = '${payments[0].order_no}'`;
        await this.query(updateOrder);

        // 记录日志
        const fs = require('fs');
        const logEntry = `${new Date().toISOString()} | PAYMENT_SUCCESS | ${data.out_trade_no}\n`;
        fs.appendFileSync('/var/log/payments.log', logEntry);

        return { success: true };
    }

    async refund(paymentNo, amount, reason) {
        console.log('处理退款...');

        // 查询支付记录
        const paymentQuery = "SELECT * FROM payments WHERE payment_no = '" + paymentNo + "'";
        const payments = await this.query(paymentQuery);

        if (payments.length === 0) {
            throw new Error('支付记录不存在');
        }

        const payment = payments[0];

        if (payment.status !== 'success') {
            throw new Error('支付状态不允许退款');
        }

        // 生成退款单号
        const refundNo = 'REF' + Date.now() + crypto.randomBytes(4).toString('hex').toUpperCase();

        // 调用退款接口 - 无重试机制 - 技术债 #32
        if (payment.method === 'wechat') {
            try {
                await axios.post(WECHAT_PAY_API + '/refund', {
                    out_trade_no: paymentNo,
                    out_refund_no: refundNo,
                    total_amount: payment.amount,
                    refund_amount: amount
                });
            } catch (e) {
                console.log('微信退款失败:', e.message);
                throw new Error('退款失败');
            }
        } else if (payment.method === 'alipay') {
            try {
                await axios.post(ALIPAY_API + '/refund', {
                    out_trade_no: paymentNo,
                    out_refund_no: refundNo,
                    refund_amount: amount
                });
            } catch (e) {
                console.log('支付宝退款失败:', e.message);
                throw new Error('退款失败');
            }
        } else if (payment.method === 'balance') {
            // 余额退款 - 直接加回，无事务
            const orderQuery = "SELECT * FROM orders WHERE order_no = '" + payment.order_no + "'";
            const orders = await this.query(orderQuery);

            if (orders.length > 0) {
                const refundQuery = `UPDATE users SET balance = balance + ${amount} WHERE id = ${orders[0].user_id}`;
                await this.query(refundQuery);
            }
        }

        // 记录退款
        const insertRefund = `INSERT INTO refunds (refund_no, payment_no, amount, reason, status, created_at)
            VALUES ('${refundNo}', '${paymentNo}', ${amount}, '${reason}', 'success', NOW())`;
        await this.query(insertRefund);

        // 更新支付状态
        const updatePayment = `UPDATE payments SET status = 'refunded' WHERE payment_no = '${paymentNo}'`;
        await this.query(updatePayment);

        return { refundNo, success: true };
    }
}

module.exports = new PaymentService();
