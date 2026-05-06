/**
 * UserService 单元测试
 * 验证重构后的用户服务
 */

jest.mock('../../src/repositories/UserRepository');
jest.mock('../../src/core/Logger', () => {
    return jest.fn().mockImplementation(() => ({
        info: jest.fn(),
        warn: jest.fn(),
        error: jest.fn(),
        debug: jest.fn()
    }));
});

const UserService = require('../../src/services/UserService');
const UserRepository = require('../../src/repositories/UserRepository');

describe('UserService', () => {
    let userService;
    let mockNotificationManager;

    beforeEach(() => {
        mockNotificationManager = {
            send: jest.fn()
        };
        userService = new UserService({ notificationManager: mockNotificationManager });
        jest.clearAllMocks();
    });

    describe('register', () => {
        beforeEach(() => {
            UserRepository.findByUsername.mockResolvedValue(null);
            UserRepository.findByEmail.mockResolvedValue(null);
            UserRepository.create.mockResolvedValue(1);
            mockNotificationManager.send.mockResolvedValue();
        });

        it('应该成功注册用户', async () => {
            const result = await userService.register('newuser', 'password123', 'new@test.com', '13800138000');

            expect(result).toHaveProperty('userId');
            expect(result.username).toBe('newuser');
            expect(result.email).toBe('new@test.com');
        });

        it('应该检查用户名唯一性', async () => {
            UserRepository.findByUsername.mockResolvedValue({ id: 1 });

            await expect(
                userService.register('existing', 'password', 'test@test.com', '13800138000')
            ).rejects.toThrow('用户名已存在');
        });

        it('应该检查邮箱唯一性', async () => {
            UserRepository.findByEmail.mockResolvedValue({ id: 1 });

            await expect(
                userService.register('newuser', 'password', 'existing@test.com', '13800138000')
            ).rejects.toThrow('邮箱已被注册');
        });

        it('应该发送欢迎通知', async () => {
            await userService.register('newuser', 'password123', 'new@test.com', '13800138000');

            expect(mockNotificationManager.send).toHaveBeenCalledWith(1, 'welcome', { username: 'newuser' });
        });
    });

    describe('login', () => {
        const bcrypt = require('bcrypt');

        beforeEach(() => {
            UserRepository.findByUsername.mockResolvedValue({
                id: 1,
                username: 'testuser',
                password: '$2b$10$hashedpassword',
                email: 'test@test.com',
                status: 'active',
                vip_level: 1
            });
            UserRepository.updateLastLogin.mockResolvedValue();
        });

        it('应该成功登录并返回 token', async () => {
            jest.spyOn(bcrypt, 'compare').mockResolvedValue(true);

            const result = await userService.login('testuser', 'password123');

            expect(result).toHaveProperty('token');
            expect(result.user.username).toBe('testuser');
        });

        it('应该拒绝错误的密码', async () => {
            jest.spyOn(bcrypt, 'compare').mockResolvedValue(false);

            await expect(
                userService.login('testuser', 'wrongpassword')
            ).rejects.toThrow('用户名或密码错误');
        });

        it('应该拒绝冻结的账户', async () => {
            UserRepository.findByUsername.mockResolvedValue({
                id: 1,
                username: 'testuser',
                status: 'frozen'
            });

            await expect(
                userService.login('testuser', 'password123')
            ).rejects.toThrow('账户已被冻结');
        });
    });
});
