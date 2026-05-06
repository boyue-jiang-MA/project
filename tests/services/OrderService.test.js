/**
 * OrderService 单元测试
 * 验证重构后的订单服务是否正确工作
 */

// Mock 所有依赖
jest.mock('../../src/repositories/OrderRepository');
jest.mock('../../src/repositories/OrderItemRepository');
jest.mock('../../src/repositories/CouponRepository');
jest.mock('../../src/repositories/UserRepository');
jest.mock('../../src/core/Logger', () => {
    return jest.fn().mockImplementation(() => ({
        info: jest.fn(),
        warn: jest.fn(),
        error: jest.fn(),
        debug: jest.fn()
    }));
});

const OrderService = require('../../src/services/OrderService');
const OrderRepository = require('../../src/repositories/OrderRepository');
const OrderItemRepository = require('../../src/repositories/OrderItemRepository');
const CouponRepository = require('../../src/repositories/CouponRepository');
const UserRepository = require('../../src/repositories/UserRepository');

describe('OrderService', () => {
    let orderService;
    let mockProductService;
    let mockPaymentService;
    let mockNotificationManager;

    beforeEach(() => {
        mockProductService = {
            getProductForOrder: jest.fn(),
            calculatePrice: jest.fn(),
            decreaseStock: jest.fn(),
            increaseStock: jest.fn()
        };

        mockPaymentService = {
            createPayment: jest.fn(),
            refund: jest.fn()
        };

        mockNotificationManager = {
            send: jest.fn()
        };

        orderService = new OrderService({
            productService: mockProductService,
            paymentService: mockPaymentService,
            notificationManager: mockNotificationManager
        });

        jest.clearAllMocks();
    });

    describe('createOrder', () => {
        const mockUser = { id: 1, username: 'testuser', vip_level: 2, status: 'active' };
        const mockProduct = { id: 100, name: 'Test Product', price: 100, stock: 10, category: 'electronics' };
        const mockItems = [{ productId: 100, quantity: 2 }];

        beforeEach(() => {
            UserRepository.getProfile.mockResolvedValue(mockUser);
            mockProductService.getProductForOrder.mockResolvedValue(mockProduct);
            mockProductService.calculatePrice.mockReturnValue(90); // VIP2 9折
            mockProductService.decreaseStock.mockResolvedValue(true);
            OrderRepository.createOrder.mockResolvedValue(1);
            OrderItemRepository.createBatch.mockResolvedValue();
            mockPaymentService.createPayment.mockResolvedValue({
                paymentNo: 'PAY123',
                paymentUrl: 'https://pay.example.com/123'
            });
            mockNotificationManager.send.mockResolvedValue();
        });

        it('应该成功创建订单', async () => {
            const result = await orderService.createOrder(
                1, mockItems, null, { city: 'Beijing' }, 'wechat'
            );

            expect(result).toHaveProperty('orderId');
            expect(result).toHaveProperty('orderNo');
            expect(result.amount).toBe(180); // 90 * 2
            expect(result.paymentUrl).toBe('https://pay.example.com/123');
        });

        it('应该验证用户状态', async () => {
            UserRepository.getProfile.mockResolvedValue({ ...mockUser, status: 'frozen' });

            await expect(
                orderService.createOrder(1, mockItems, null, {}, 'wechat')
            ).rejects.toThrow('用户账户已被冻结');
        });

        it('应该验证库存', async () => {
            mockProductService.getProductForOrder.mockResolvedValue({ ...mockProduct, stock: 1 });

            await expect(
                orderService.createOrder(1, mockItems, null, {}, 'wechat')
            ).rejects.toThrow('库存不足');
        });

        it('应该处理优惠券', async () => {
            CouponRepository.findByCode.mockResolvedValue({
                id: 1,
                code: 'SAVE20',
                type: 'percent',
                value: 20
            });
            CouponRepository.markAsUsed.mockResolvedValue(true);

            const result = await orderService.createOrder(
                1, mockItems, 'SAVE20', {}, 'wechat'
            );

            expect(result.amount).toBe(144); // 180 * 0.8
            expect(CouponRepository.markAsUsed).toHaveBeenCalledWith(1, 1);
        });

        it('支付失败时应该回滚库存', async () => {
            mockPaymentService.createPayment.mockRejectedValue(new Error('支付创建失败'));

            await expect(
                orderService.createOrder(1, mockItems, null, {}, 'wechat')
            ).rejects.toThrow('支付创建失败');

            expect(mockProductService.increaseStock).toHaveBeenCalled();
        });

        it('应该发送通知', async () => {
            await orderService.createOrder(1, mockItems, null, {}, 'wechat');

            expect(mockNotificationManager.send).toHaveBeenCalledWith(
                1,
                'order_created',
                expect.objectContaining({ orderNo: expect.any(String) })
            );
        });
    });

    describe('cancelOrder', () => {
        const mockOrder = {
            id: 1,
            order_no: 'ORD123',
            user_id: 1,
            status: 'pending',
            final_amount: 100
        };

        beforeEach(() => {
            UserRepository.getProfile.mockResolvedValue({ id: 1, status: 'active' });
            OrderRepository.getOrderWithUser.mockResolvedValue(mockOrder);
            OrderItemRepository.findByOrderId.mockResolvedValue([
                { product_id: 100, quantity: 2 }
            ]);
            OrderRepository.updateStatus.mockResolvedValue();
            mockProductService.increaseStock.mockResolvedValue(true);
            mockNotificationManager.send.mockResolvedValue();
        });

        it('应该成功取消待支付订单', async () => {
            const result = await orderService.cancelOrder(1, 1, '不想买了');

            expect(result.success).toBe(true);
            expect(result.orderNo).toBe('ORD123');
            expect(OrderRepository.updateStatus).toHaveBeenCalledWith(1, 'cancelled', { reason: '不想买了' });
        });

        it('应该在取消已支付订单时执行退款', async () => {
            OrderRepository.getOrderWithUser.mockResolvedValue({ ...mockOrder, status: 'paid' });
            mockPaymentService.refund.mockResolvedValue();

            await orderService.cancelOrder(1, 1, '不想买了');

            expect(mockPaymentService.refund).toHaveBeenCalledWith('ORD123', 100, '不想买了');
        });

        it('应该恢复库存', async () => {
            await orderService.cancelOrder(1, 1, '不想买了');

            expect(mockProductService.increaseStock).toHaveBeenCalledWith(100, 2);
        });
    });
});
