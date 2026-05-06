/**
 * 通知管理器
 * 重构目标: 消除 3 个模块中重复的通知发送代码
 * 应用模式: Strategy Pattern + Template Method
 */

const Logger = require('../core/Logger');

class NotificationManager {
    constructor() {
        this.channels = {};
        this.logger = new Logger('Notification');
    }

    registerChannel(name, channel) {
        this.channels[name] = channel;
        this.logger.info('渠道注册', { channel: name });
    }

    async send(userId, template, data) {
        const results = {};

        for (const [name, channel] of Object.entries(this.channels)) {
            try {
                const result = await channel.send(userId, template, data);
                results[name] = { success: true, result };
                this.logger.info('通知发送成功', { userId, channel: name, template });
            } catch (error) {
                results[name] = { success: false, error: error.message };
                this.logger.warn('通知发送失败', { userId, channel: name, error: error.message });
            }
        }

        return results;
    }

    async sendToChannel(channelName, userId, template, data) {
        const channel = this.channels[channelName];
        if (!channel) {
            throw new Error(`通知渠道不存在: ${channelName}`);
        }

        try {
            const result = await channel.send(userId, template, data);
            this.logger.info('通知发送成功', { userId, channel: channelName, template });
            return { success: true, result };
        } catch (error) {
            this.logger.warn('通知发送失败', { userId, channel: channelName, error: error.message });
            return { success: false, error: error.message };
        }
    }
}

// 单例
let instance = null;
module.exports = {
    getInstance: () => {
        if (!instance) {
            instance = new NotificationManager();
        }
        return instance;
    },
    NotificationManager
};
