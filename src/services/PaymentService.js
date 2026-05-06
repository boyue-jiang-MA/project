/**
 * 支付服务 - 重构后
 * 重构前: 241 行，与订单服务强耦合，硬编码支付渠道
 * 重构后: ~120 行，支付渠道策略模式
 */

const crypto = require('crypto');
const axios = require('axios');
const config = require('../config');
const PaymentRepository = require('../repositories/PaymentRepository');
const OrderRepository = require('../repositories/OrderRepository');
const UserRepository = require('../repositories/UserRepository');
const Logger = require('../core/Logger');
const { ValidationError, NotFoundError } = require('../core/ErrorHandler');

// 支付渠道策略
const PAYMENT_STRATEGIES = {
    wechat: {
        create: async (paymentNo, amount, orderNo) => {
            const response = await axios.post(config.payment.wechat.apiUrl + '/unifiedorder', {
                out_trade_no: paymentNo,
                total_amount: amount * 100,
                body: '订单支付-' + orderNo,
                notify_url: config.payment.wechat.notifyUrl
            });
            return { paymentUrl: response.data.payment_url };
        },
        refund: async (paymentNo, amount) => {
            await axios.post(config.payment.wechat.apiUrl + '/refund', {
                out_trade_no: paymentNo,
                refund_amount: amount
            });
        },
        verifySign: (data) => {
            const sign = crypto.createHash('md5')
                .update(data.out_trade_no + data.total_amount + config.payment.wechat.secret)
                .digest('hex');
            return sign === data.sign;
        }
    },
    alipay: {
        create: async (paymentNo, amount, orderNo) => {
            const response = await axios.post(config.payment.alipay.apiUrl + '/pay', {
                out_trade_no: paymentNo,
                total_amount: amount,
                subject: '订单支付-' + orderNo,
                notify_url: config.payment.alipay.notifyUrl
            });
            return { paymentUrl: response.data.payment_url };
        },
        refund: async (paymentNo, amount) => {
            await axios.post(config.payment.alipay.apiUrl + '/refund', {
                out_trade_no: paymentNo,
                refund_amount: amount
            });
        },
        verifySign: (data) => {
            const sign = crypto.createHash('sha256')
                .update(data.out_trade_no + data.total_amount + config.payment.alipay.secret)
                .digest('hex');
            return sign === data.sign;
        }
    },
    balance: {
        create: async (paymentNo, amount, orderNo, userId) => {
            const user = await UserRepository.findById(userId);
            if (!user || user.balance < amount) {
                throw new ValidationError('余额不足');
            }

            await UserRepository.updateBalance(userId, -amount);
            await OrderRepository.updateStatus(
                (await PaymentRepository.findByPaymentNo(paymentNo)).order_id,
                'paid'
            );

            return { status: 'success' };
        },
        refund: async (paymentNo, amount, userId) => {
            await UserRepository.updateBalance(userId, amount);
        },
        verifySign: () => true
    }
};

class PaymentService {
    constructor({ notificationManager }) {
        this.notificationManager = notificationManager;
        this.logger = new Logger('PaymentService');
    }

    async createPayment(orderNo, amount, method, userId) {
        this.logger.info('创建支付', { orderNo, amount, method });

        // 验证订单
        const order = await OrderRepository.findByOrderNo(orderNo);
        if (!order) {
            throw new NotFoundError('订单', orderNo);
        }
        if (order.status !== 'pending') {
            throw new ValidationError('订单状态不允许支付');
        }

        // 生成支付单号
        const paymentNo = this._generatePaymentNo();

        // 获取支付策略
        const strategy = PAYMENT_STRATEGIES[method];
        if (!strategy) {
            throw new ValidationError(`不支持的支付方式: ${method}`);
        }

        // 创建支付记录
        await PaymentRepository.createPayment({
            paymentNo,
            orderNo,
            amount,
            method
        });

        // 调用支付渠道
        const result = await strategy.create(paymentNo, amount, orderNo, userId);

        this.logger.info('支付创建成功', { paymentNo, orderNo });

        return {
            paymentNo,
            paymentUrl: result.paymentUrl || null,
            status: result.status || 'pending'
        };
    }

    async handlePaymentNotify(method, data) {
        this.logger.info('处理支付回调', { method });

        const strategy = PAYMENT_STRATEGIES[method];
        if (!strategy) {
            throw new ValidationError(`未知的支付方式: ${method}`);
        }

        // 验证签名
        if (!strategy.verifySign(data)) {
            throw new ValidationError('签名验证失败');
        }

        // 更新支付状态
        await PaymentRepository.updateStatus(data.out_trade_no, 'success');

        // 更新订单状态
        const payment = await PaymentRepository.findByPaymentNo(data.out_trade_no);
        if (payment) {
            const order = await OrderRepository.findByOrderNo(payment.order_no);
            if (order) {
                await OrderRepository.updateStatus(order.id, 'paid');

                // 发送支付成功通知
                await this.notificationManager.send(order.user_id, 'payment_success', {
                    orderNo: order.order_no,
                    amount: payment.amount
                });
            }
        }

        return { success: true };
    }

    async refund(paymentNo, amount, reason) {
        this.logger.info('处理退款', { paymentNo, amount });

        const payment = await PaymentRepository.findByPaymentNo(paymentNo);
        if (!payment) {
            throw new NotFoundError('支付记录', paymentNo);
        }
        if (payment.status !== 'success') {
            throw new ValidationError('支付状态不允许退款');
        }

        const strategy = PAYMENT_STRATEGIES[payment.method];
        if (!strategy.refund) {
            throw new ValidationError('该支付方式不支持退款');
        }

        // 生成退款单号
        const refundNo = 'REF' + Date.now() + crypto.randomBytes(4).toString('hex').toUpperCase();

        // 调用退款接口
        await strategy.refund(paymentNo, amount, payment.user_id);

        // 更新支付状态
        await PaymentRepository.updateStatus(paymentNo, 'refunded');

        this.logger.info('退款成功', { refundNo, paymentNo });

        return { refundNo, success: true };
    }

    _generatePaymentNo() {
        return 'PAY' + Date.now() + crypto.randomBytes(4).toString('hex').toUpperCase();
    }
}

module.exports = PaymentService;
