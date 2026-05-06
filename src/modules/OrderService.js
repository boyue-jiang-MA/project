/**
 * 订单服务 - 遗留代码
 * 问题：God Class，混合了订单处理、支付、库存、通知、日志等所有职责
 */
const mysql = require('mysql');
const nodemailer = require('nodemailer');
const axios = require('axios');

// 硬编码配置 - 技术债 #1
const DB_HOST = '192.168.1.100';
const DB_USER = 'root';
const DB_PASS = 'password123';
const PAYMENT_API = 'https://payment.internal.com/api/v1';
const SMS_API = 'https://sms.internal.com/send';

class OrderService {
    constructor() {
        // 直接在构造函数中创建数据库连接 - 技术债 #2
        this.db = mysql.createConnection({
            host: DB_HOST,
            user: DB_USER,
            password: DB_PASS,
            database: 'ecommerce'
        });
        this.db.connect();

        // 硬编码的邮件配置 - 技术债 #3
        this.mailer = nodemailer.createTransport({
            host: 'smtp.internal.com',
            port: 587,
            auth: {
                user: 'noreply@company.com',
                pass: 'emailpass123'
            }
        });
    }

    // 超长方法，超过200行 - 技术债 #4
    async createOrder(userId, items, couponCode, address, paymentMethod) {
        console.log('开始创建订单...');
        console.log('时间:', new Date().toISOString());
        console.log('用户ID:', userId);
        console.log('商品数量:', items.length);

        // 1. 验证用户 - 直接SQL查询，无参数化 - 安全漏洞 #1
        const userQuery = "SELECT * FROM users WHERE id = " + userId;
        const user = await new Promise((resolve, reject) => {
            this.db.query(userQuery, (err, results) => {
                if (err) reject(err);
                else resolve(results[0]);
            });
        });

        if (!user) {
            console.log('用户不存在');
            throw new Error('用户不存在');
        }

        if (user.status !== 'active') {
            console.log('用户状态异常:', user.status);
            throw new Error('用户账户已被冻结');
        }

        console.log('用户验证通过:', user.username);

        // 2. 验证商品和库存 - 嵌套回调地狱 - 技术债 #5
        let totalAmount = 0;
        let orderItems = [];

        for (let i = 0; i < items.length; i++) {
            const item = items[i];
            const productQuery = "SELECT * FROM products WHERE id = " + item.productId;

            const product = await new Promise((resolve, reject) => {
                this.db.query(productQuery, (err, results) => {
                    if (err) reject(err);
                    else resolve(results[0]);
                });
            });

            if (!product) {
                throw new Error('商品不存在: ' + item.productId);
            }

            if (product.stock < item.quantity) {
                throw new Error('库存不足: ' + product.name);
            }

            // 价格计算逻辑 - 硬编码折扣规则 - 技术债 #6
            let price = product.price;
            if (user.vip_level === 1) {
                price = price * 0.95; // VIP1 95折
            } else if (user.vip_level === 2) {
                price = price * 0.90; // VIP2 9折
            } else if (user.vip_level === 3) {
                price = price * 0.85; // VIP3 85折
            }

            // 满减活动 - 硬编码业务规则 - 技术债 #7
            if (product.category === 'electronics' && price > 1000) {
                price = price - 100;
            }
            if (product.category === 'clothing' && item.quantity >= 3) {
                price = price * 0.8;
            }

            totalAmount += price * item.quantity;
            orderItems.push({
                productId: product.id,
                name: product.name,
                price: price,
                quantity: item.quantity,
                subtotal: price * item.quantity
            });

            console.log('商品:', product.name, '单价:', price, '数量:', item.quantity);
        }

        // 3. 处理优惠券 - 直接SQL，无事务 - 技术债 #8
        let discount = 0;
        if (couponCode) {
            const couponQuery = "SELECT * FROM coupons WHERE code = '" + couponCode + "' AND used = 0";
            const coupon = await new Promise((resolve, reject) => {
                this.db.query(couponQuery, (err, results) => {
                    if (err) reject(err);
                    else resolve(results[0]);
                });
            });

            if (!coupon) {
                throw new Error('优惠券无效或已使用');
            }

            if (coupon.type === 'fixed') {
                discount = coupon.value;
            } else if (coupon.type === 'percent') {
                discount = totalAmount * (coupon.value / 100);
            }

            // 更新优惠券状态 - 无事务保护 - 技术债 #9
            const updateCoupon = "UPDATE coupons SET used = 1, used_by = " + userId + ", used_at = NOW() WHERE id = " + coupon.id;
            await new Promise((resolve, reject) => {
                this.db.query(updateCoupon, (err) => {
                    if (err) reject(err);
                    else resolve();
                });
            });
        }

        const finalAmount = totalAmount - discount;
        console.log('总金额:', totalAmount, '优惠:', discount, '实付:', finalAmount);

        // 4. 创建订单记录 - 无事务 - 技术债 #10
        const orderNo = 'ORD' + Date.now() + Math.random().toString(36).substr(2, 5).toUpperCase();
        const createOrderSql = `INSERT INTO orders (order_no, user_id, total_amount, discount, final_amount, status, address, payment_method, created_at)
            VALUES ('${orderNo}', ${userId}, ${totalAmount}, ${discount}, ${finalAmount}, 'pending', '${JSON.stringify(address)}', '${paymentMethod}', NOW())`;

        const orderId = await new Promise((resolve, reject) => {
            this.db.query(createOrderSql, (err, result) => {
                if (err) reject(err);
                else resolve(result.insertId);
            });
        });

        // 5. 创建订单明细 - 批量插入效率低 - 技术债 #11
        for (const item of orderItems) {
            const itemSql = `INSERT INTO order_items (order_id, product_id, product_name, price, quantity, subtotal)
                VALUES (${orderId}, ${item.productId}, '${item.name}', ${item.price}, ${item.quantity}, ${item.subtotal})`;
            await new Promise((resolve, reject) => {
                this.db.query(itemSql, (err) => {
                    if (err) reject(err);
                    else resolve();
                });
            });
        }

        // 6. 扣减库存 - 无乐观锁 - 技术债 #12
        for (const item of items) {
            const stockSql = `UPDATE products SET stock = stock - ${item.quantity} WHERE id = ${item.productId}`;
            await new Promise((resolve, reject) => {
                this.db.query(stockSql, (err) => {
                    if (err) reject(err);
                    else resolve();
                });
            });
        }

        // 7. 调用支付接口 - 同步阻塞，无重试 - 技术债 #13
        let paymentResult;
        try {
            paymentResult = await axios.post(PAYMENT_API + '/create', {
                order_no: orderNo,
                amount: finalAmount,
                method: paymentMethod,
                user_id: userId
            });
        } catch (e) {
            console.log('支付接口调用失败:', e.message);
            // 回滚库存 - 手动回滚，容易遗漏 - 技术债 #14
            for (const item of items) {
                const rollbackSql = `UPDATE products SET stock = stock + ${item.quantity} WHERE id = ${item.productId}`;
                await new Promise((resolve, reject) => {
                    this.db.query(rollbackSql, (err) => {
                        if (err) reject(err);
                        else resolve();
                    });
                });
            }
            throw new Error('支付创建失败');
        }

        // 8. 发送通知 - 混合在业务逻辑中 - 技术债 #15
        // 短信通知
        try {
            await axios.post(SMS_API, {
                phone: user.phone,
                content: `您的订单 ${orderNo} 已创建，金额 ${finalAmount} 元`
            });
        } catch (e) {
            console.log('短信发送失败:', e.message);
            // 不影响主流程，但日志不完整
        }

        // 邮件通知
        try {
            await this.mailer.sendMail({
                from: 'noreply@company.com',
                to: user.email,
                subject: '订单创建成功',
                html: `<h1>订单创建成功</h1><p>订单号: ${orderNo}</p><p>金额: ${finalAmount}元</p>`
            });
        } catch (e) {
            console.log('邮件发送失败:', e.message);
        }

        // 9. 记录日志 - 直接写文件，无日志框架 - 技术债 #16
        const fs = require('fs');
        const logEntry = `${new Date().toISOString()} | ORDER_CREATED | ${orderNo} | ${userId} | ${finalAmount}\n`;
        fs.appendFileSync('/var/log/orders.log', logEntry);

        // 10. 调用物流接口 - 与订单创建强耦合 - 技术债 #17
        try {
            await axios.post('https://logistics.internal.com/api/prepare', {
                order_no: orderNo,
                address: address,
                items: orderItems
            });
        } catch (e) {
            console.log('物流接口调用失败:', e.message);
        }

        console.log('订单创建成功:', orderNo);

        return {
            orderId: orderId,
            orderNo: orderNo,
            amount: finalAmount,
            paymentUrl: paymentResult.data.payment_url
        };
    }

    // 另一个超长方法 - 大量重复代码 - 技术债 #18
    async cancelOrder(orderId, userId, reason) {
        console.log('开始取消订单...');
        console.log('时间:', new Date().toISOString());
        console.log('订单ID:', orderId, '用户ID:', userId);

        // 验证用户 - 重复代码
        const userQuery = "SELECT * FROM users WHERE id = " + userId;
        const user = await new Promise((resolve, reject) => {
            this.db.query(userQuery, (err, results) => {
                if (err) reject(err);
                else resolve(results[0]);
            });
        });

        if (!user) {
            throw new Error('用户不存在');
        }

        // 查询订单
        const orderQuery = "SELECT * FROM orders WHERE id = " + orderId + " AND user_id = " + userId;
        const order = await new Promise((resolve, reject) => {
            this.db.query(orderQuery, (err, results) => {
                if (err) reject(err);
                else resolve(results[0]);
            });
        });

        if (!order) {
            throw new Error('订单不存在');
        }

        if (order.status !== 'pending' && order.status !== 'paid') {
            throw new Error('订单状态不允许取消');
        }

        // 查询订单明细
        const itemsQuery = "SELECT * FROM order_items WHERE order_id = " + orderId;
        const orderItems = await new Promise((resolve, reject) => {
            this.db.query(itemsQuery, (err, results) => {
                if (err) reject(err);
                else resolve(results);
            });
        });

        // 恢复库存 - 无乐观锁
        for (const item of orderItems) {
            const stockSql = `UPDATE products SET stock = stock + ${item.quantity} WHERE id = ${item.product_id}`;
            await new Promise((resolve, reject) => {
                this.db.query(stockSql, (err) => {
                    if (err) reject(err);
                    else resolve();
                });
            });
        }

        // 如果已支付，需要退款
        if (order.status === 'paid') {
            try {
                await axios.post(PAYMENT_API + '/refund', {
                    order_no: order.order_no,
                    amount: order.final_amount,
                    reason: reason
                });
            } catch (e) {
                console.log('退款接口调用失败:', e.message);
                throw new Error('退款失败，请联系客服');
            }
        }

        // 更新订单状态
        const updateSql = `UPDATE orders SET status = 'cancelled', cancel_reason = '${reason}', cancelled_at = NOW() WHERE id = ${orderId}`;
        await new Promise((resolve, reject) => {
            this.db.query(updateSql, (err) => {
                if (err) reject(err);
                else resolve();
            });
        });

        // 发送通知 - 重复代码
        try {
            await axios.post(SMS_API, {
                phone: user.phone,
                content: `您的订单 ${order.order_no} 已取消`
            });
        } catch (e) {
            console.log('短信发送失败:', e.message);
        }

        try {
            await this.mailer.sendMail({
                from: 'noreply@company.com',
                to: user.email,
                subject: '订单已取消',
                html: `<h1>订单已取消</h1><p>订单号: ${order.order_no}</p><p>原因: ${reason}</p>`
            });
        } catch (e) {
            console.log('邮件发送失败:', e.message);
        }

        // 记录日志 - 重复代码
        const fs = require('fs');
        const logEntry = `${new Date().toISOString()} | ORDER_CANCELLED | ${order.order_no} | ${userId} | ${reason}\n`;
        fs.appendFileSync('/var/log/orders.log', logEntry);

        console.log('订单取消成功');

        return { success: true, orderNo: order.order_no };
    }

    // 查询订单 - 继续混合职责
    async getOrderDetail(orderId, userId) {
        const query = `
            SELECT o.*, u.username, u.email, u.phone
            FROM orders o
            JOIN users u ON o.user_id = u.id
            WHERE o.id = ${orderId} AND o.user_id = ${userId}
        `;

        const order = await new Promise((resolve, reject) => {
            this.db.query(query, (err, results) => {
                if (err) reject(err);
                else resolve(results[0]);
            });
        });

        if (!order) {
            throw new Error('订单不存在');
        }

        const itemsQuery = "SELECT * FROM order_items WHERE order_id = " + orderId;
        const items = await new Promise((resolve, reject) => {
            this.db.query(itemsQuery, (err, results) => {
                if (err) reject(err);
                else resolve(results);
            });
        });

        order.items = items;

        // 记录访问日志 - 继续混合
        const fs = require('fs');
        const logEntry = `${new Date().toISOString()} | ORDER_VIEWED | ${orderId} | ${userId}\n`;
        fs.appendFileSync('/var/log/orders.log', logEntry);

        return order;
    }
}

module.exports = new OrderService();
