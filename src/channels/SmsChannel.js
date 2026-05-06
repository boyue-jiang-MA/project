/**
 * 短信通知渠道
 */

const axios = require('axios');
const config = require('../config');
const UserRepository = require('../repositories/UserRepository');
const Logger = require('../core/Logger');

// 消息模板
const TEMPLATES = {
    order_created: (data) => `您的订单 ${data.orderNo} 已创建，金额 ${data.amount} 元`,
    order_cancelled: (data) => `您的订单 ${data.orderNo} 已取消`,
    payment_success: (data) => `订单 ${data.orderNo} 支付成功，金额 ${data.amount} 元`,
    refund_success: (data) => `订单 ${data.orderNo} 退款 ${data.amount} 元已到账`,
    welcome: (data) => `欢迎注册，${data.username}！`
};

class SmsChannel {
    constructor() {
        this.apiUrl = config.sms.apiUrl;
        this.logger = new Logger('SmsChannel');
    }

    async send(userId, template, data) {
        const user = await UserRepository.getProfile(userId);
        if (!user || !user.phone) {
            throw new Error('用户手机号不存在');
        }

        const messageFn = TEMPLATES[template];
        if (!messageFn) {
            throw new Error(`短信模板不存在: ${template}`);
        }

        const content = messageFn(data);

        const response = await axios.post(this.apiUrl, {
            phone: user.phone,
            content
        });

        return response.data;
    }
}

module.exports = SmsChannel;
