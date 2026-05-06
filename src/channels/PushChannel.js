/**
 * 推送通知渠道
 */

const axios = require('axios');
const config = require('../config');
const Logger = require('../core/Logger');

const TEMPLATES = {
    order_created: (data) => ({
        title: '订单创建成功',
        content: `订单 ${data.orderNo} 已创建，金额 ${data.amount} 元`
    }),
    order_cancelled: (data) => ({
        title: '订单已取消',
        content: `订单 ${data.orderNo} 已取消`
    }),
    payment_success: (data) => ({
        title: '支付成功',
        content: `订单 ${data.orderNo} 支付成功`
    })
};

class PushChannel {
    constructor() {
        this.apiUrl = config.push.apiUrl;
        this.logger = new Logger('PushChannel');
    }

    async send(userId, template, data) {
        const templateFn = TEMPLATES[template];
        if (!templateFn) {
            throw new Error(`推送模板不存在: ${template}`);
        }

        const { title, content } = templateFn(data);

        const response = await axios.post(this.apiUrl, {
            user_id: userId,
            title,
            content
        });

        return response.data;
    }
}

module.exports = PushChannel;
