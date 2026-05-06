/**
 * 邮件通知渠道
 */

const nodemailer = require('nodemailer');
const config = require('../config');
const UserRepository = require('../repositories/UserRepository');
const Logger = require('../core/Logger');

// 邮件模板
const TEMPLATES = {
    order_created: (data) => ({
        subject: '订单创建成功',
        html: `<h1>订单创建成功</h1><p>订单号: ${data.orderNo}</p><p>金额: ${data.amount}元</p>`
    }),
    order_cancelled: (data) => ({
        subject: '订单已取消',
        html: `<h1>订单已取消</h1><p>订单号: ${data.orderNo}</p><p>原因: ${data.reason}</p>`
    }),
    payment_success: (data) => ({
        subject: '支付成功',
        html: `<h1>支付成功</h1><p>订单号: ${data.orderNo}</p><p>金额: ${data.amount}元</p>`
    }),
    refund_success: (data) => ({
        subject: '退款成功',
        html: `<h1>退款成功</h1><p>订单号: ${data.orderNo}</p><p>退款金额: ${data.amount}元</p>`
    })
};

class EmailChannel {
    constructor() {
        this.mailer = nodemailer.createTransport({
            host: config.email.host,
            port: config.email.port,
            auth: {
                user: config.email.user,
                pass: config.email.password
            }
        });
        this.from = config.email.user;
        this.logger = new Logger('EmailChannel');
    }

    async send(userId, template, data) {
        const user = await UserRepository.getProfile(userId);
        if (!user || !user.email) {
            throw new Error('用户邮箱不存在');
        }

        const templateFn = TEMPLATES[template];
        if (!templateFn) {
            throw new Error(`邮件模板不存在: ${template}`);
        }

        const { subject, html } = templateFn(data);

        const result = await this.mailer.sendMail({
            from: this.from,
            to: user.email,
            subject,
            html
        });

        return result;
    }
}

module.exports = EmailChannel;
