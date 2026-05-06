/**
 * NotificationManager 单元测试
 * 验证通知渠道抽象是否正确工作
 */

jest.mock('../../src/core/Logger', () => {
    return jest.fn().mockImplementation(() => ({
        info: jest.fn(),
        warn: jest.fn(),
        error: jest.fn(),
        debug: jest.fn()
    }));
});

const { NotificationManager } = require('../../src/channels/NotificationManager');

describe('NotificationManager', () => {
    let manager;
    let mockChannel1;
    let mockChannel2;

    beforeEach(() => {
        manager = new NotificationManager();
        mockChannel1 = { send: jest.fn().mockResolvedValue({ success: true }) };
        mockChannel2 = { send: jest.fn().mockResolvedValue({ success: true }) };
    });

    describe('registerChannel', () => {
        it('应该注册通知渠道', () => {
            manager.registerChannel('sms', mockChannel1);

            expect(manager.channels['sms']).toBe(mockChannel1);
        });
    });

    describe('send', () => {
        beforeEach(() => {
            manager.registerChannel('sms', mockChannel1);
            manager.registerChannel('email', mockChannel2);
        });

        it('应该向所有渠道发送通知', async () => {
            const results = await manager.send(1, 'order_created', { orderNo: 'ORD123' });

            expect(mockChannel1.send).toHaveBeenCalledWith(1, 'order_created', { orderNo: 'ORD123' });
            expect(mockChannel2.send).toHaveBeenCalledWith(1, 'order_created', { orderNo: 'ORD123' });
            expect(results.sms.success).toBe(true);
            expect(results.email.success).toBe(true);
        });

        it('单个渠道失败不应影响其他渠道', async () => {
            mockChannel1.send.mockRejectedValue(new Error('SMS 失败'));

            const results = await manager.send(1, 'order_created', { orderNo: 'ORD123' });

            expect(results.sms.success).toBe(false);
            expect(results.sms.error).toBe('SMS 失败');
            expect(results.email.success).toBe(true);
        });
    });

    describe('sendToChannel', () => {
        beforeEach(() => {
            manager.registerChannel('sms', mockChannel1);
        });

        it('应该向指定渠道发送通知', async () => {
            const result = await manager.sendToChannel('sms', 1, 'order_created', { orderNo: 'ORD123' });

            expect(result.success).toBe(true);
            expect(mockChannel1.send).toHaveBeenCalled();
        });

        it('不存在的渠道应抛出错误', async () => {
            await expect(
                manager.sendToChannel('push', 1, 'order_created', {})
            ).rejects.toThrow('通知渠道不存在: push');
        });
    });
});
