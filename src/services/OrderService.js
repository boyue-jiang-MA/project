/**
 * 订单服务 - 重构后
 * 重构前: 411 行，混合了支付、库存、通知、日志等所有职责
 * 重构后: ~120 行，仅保留订单核心编排逻辑
 *
 * 变更:
 * - 数据访问 → OrderRepository, OrderItemRepository
 * - 库存操作 → 委托 ProductService
 * - 支付创建 → 委托 PaymentService
 * - 通知发送 → 委托 NotificationManager
 * - 日志记录 → 注入 Logger
 */

const crypto = require('crypto');
const OrderRepository = require('../repositories/OrderRepository');
const OrderItemRepository = require('../repositories/OrderItemRepository');
const CouponRepository = require('../repositories/CouponRepository');
const UserRepository = require('../repositories/UserRepository');
const Logger = require('../core/Logger');
const { ValidationError, NotFoundError } = require('../core/ErrorHandler');

class OrderService {
    constructor({ productService, paymentService, notificationManager }) {
        this.productService = productService;
        this.paymentService = paymentService;
        this.notificationManager = notificationManager;
        this.logger = new Logger('OrderService');
    }

    async createOrder(userId, items, couponCode, address, paymentMethod) {
        this.logger.info('开始创建订单', { userId, itemCount: items.length });

        // 1. 验证用户
        const user = await this._validateUser(userId);

        // 2. 验证商品并计算价格
        const { orderItems, totalAmount } = await this._processItems(items, user.vip_level);

        // 3. 处理优惠券
        const discount = await this._processCoupon(couponCode, userId, totalAmount);
        const finalAmount = totalAmount - discount;

        // 4. 创建订单记录
        const orderNo = this._generateOrderNo();
        const orderId = await OrderRepository.createOrder({
            orderNo,
            userId,
            totalAmount,
            discount,
            finalAmount,
            address,
            paymentMethod
        });

        // 5. 创建订单明细 (批量插入)
        await OrderItemRepository.createBatch(
            orderItems.map(item => ({ ...item, orderId }))
        );

        // 6. 扣减库存 (委托 ProductService)
        await this._decreaseStock(items);

        // 7. 创建支付 (委托 PaymentService)
        let paymentResult;
        try {
            paymentResult = await this.paymentService.createPayment(
                orderNo, finalAmount, paymentMethod, userId
            );
        } catch (error) {
            // 支付失败，回滚库存
            await this._rollbackStock(items);
            throw error;
        }

        // 8. 发送通知 (委托 NotificationManager)
        await this.notificationManager.send(userId, 'order_created', {
            orderNo,
            amount: finalAmount
        });

        this.logger.info('订单创建成功', { orderNo, orderId, amount: finalAmount });

        return {
            orderId,
            orderNo,
            amount: finalAmount,
            paymentUrl: paymentResult.paymentUrl
        };
    }

    async cancelOrder(orderId, userId, reason) {
        this.logger.info('开始取消订单', { orderId, userId });

        // 1. 验证用户
        await this._validateUser(userId);

        // 2. 获取订单
        const order = await OrderRepository.getOrderWithUser(orderId, userId);
        if (!order) {
            throw new NotFoundError('订单', orderId);
        }

        if (!['pending', 'paid'].includes(order.status)) {
            throw new ValidationError('订单状态不允许取消');
        }

        // 3. 恢复库存
        const orderItems = await OrderItemRepository.findByOrderId(orderId);
        await this._rollbackStock(orderItems);

        // 4. 如果已支付，执行退款
        if (order.status === 'paid') {
            await this.paymentService.refund(order.order_no, order.final_amount, reason);
        }

        // 5. 更新订单状态
        await OrderRepository.updateStatus(orderId, 'cancelled', { reason });

        // 6. 发送通知
        await this.notificationManager.send(userId, 'order_cancelled', {
            orderNo: order.order_no,
            reason
        });

        this.logger.info('订单取消成功', { orderNo: order.order_no });

        return { success: true, orderNo: order.order_no };
    }

    async getOrderDetail(orderId, userId) {
        const order = await OrderRepository.getOrderWithUser(orderId, userId);
        if (!order) {
            throw new NotFoundError('订单', orderId);
        }

        order.items = await OrderItemRepository.findByOrderId(orderId);

        this.logger.debug('订单详情查询', { orderId, userId });

        return order;
    }

    // 私有方法 - 业务逻辑辅助

    async _validateUser(userId) {
        const user = await UserRepository.getProfile(userId);
        if (!user) {
            throw new NotFoundError('用户', userId);
        }
        if (user.status !== 'active') {
            throw new ValidationError('用户账户已被冻结');
        }
        return user;
    }

    async _processItems(items, vipLevel) {
        let totalAmount = 0;
        const orderItems = [];

        for (const item of items) {
            const product = await this.productService.getProductForOrder(item.productId);

            if (product.stock < item.quantity) {
                throw new ValidationError(`库存不足: ${product.name}`);
            }

            const price = this.productService.calculatePrice(product, vipLevel);
            const subtotal = price * item.quantity;
            totalAmount += subtotal;

            orderItems.push({
                productId: product.id,
                name: product.name,
                price,
                quantity: item.quantity,
                subtotal
            });
        }

        return { orderItems, totalAmount };
    }

    async _processCoupon(couponCode, userId, totalAmount) {
        if (!couponCode) return 0;

        const coupon = await CouponRepository.findByCode(couponCode);
        if (!coupon) {
            throw new ValidationError('优惠券无效或已使用');
        }

        let discount = 0;
        if (coupon.type === 'fixed') {
            discount = coupon.value;
        } else if (coupon.type === 'percent') {
            discount = totalAmount * (coupon.value / 100);
        }

        await CouponRepository.markAsUsed(coupon.id, userId);

        return discount;
    }

    async _decreaseStock(items) {
        for (const item of items) {
            const success = await this.productService.decreaseStock(item.productId, item.quantity);
            if (!success) {
                // 回滚已扣减的库存
                await this._rollbackStock(items.slice(0, items.indexOf(item)));
                throw new ValidationError('库存扣减失败');
            }
        }
    }

    async _rollbackStock(items) {
        for (const item of items) {
            await this.productService.increaseStock(item.productId, item.quantity || item.subtotal / item.price);
        }
    }

    _generateOrderNo() {
        return 'ORD' + Date.now() + crypto.randomBytes(4).toString('hex').toUpperCase();
    }
}

module.exports = OrderService;
