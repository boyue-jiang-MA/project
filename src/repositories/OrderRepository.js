/**
 * 订单仓储
 * 重构目标: 消除 OrderService 中的 SQL 注入和复杂查询
 */

const BaseRepository = require('./BaseRepository');

class OrderRepository extends BaseRepository {
    constructor() {
        super('orders');
    }

    async findByOrderNo(orderNo) {
        const sql = `SELECT * FROM ?? WHERE order_no = ?`;
        const results = await this.db.query(sql, [this.tableName, orderNo]);
        return results[0] || null;
    }

    async findByUserId(userId, options = {}) {
        return await this.findAll({ user_id: userId }, {
            orderBy: 'created_at',
            orderDesc: true,
            ...options
        });
    }

    async createOrder(orderData) {
        const sql = `INSERT INTO orders (order_no, user_id, total_amount, discount, final_amount, status, address, payment_method, created_at)
            VALUES (?, ?, ?, ?, ?, 'pending', ?, ?, NOW())`;
        const result = await this.db.query(sql, [
            orderData.orderNo,
            orderData.userId,
            orderData.totalAmount,
            orderData.discount,
            orderData.finalAmount,
            JSON.stringify(orderData.address),
            orderData.paymentMethod
        ]);
        return result.insertId;
    }

    async updateStatus(orderId, status, extraData = {}) {
        let sql = `UPDATE orders SET status = ?`;
        const params = [status];

        if (status === 'paid') {
            sql += `, paid_at = NOW()`;
        } else if (status === 'cancelled') {
            sql += `, cancel_reason = ?, cancelled_at = NOW()`;
            params.push(extraData.reason);
        }

        sql += ` WHERE id = ?`;
        params.push(orderId);

        return await this.db.query(sql, params);
    }

    async getOrderWithUser(orderId, userId) {
        const sql = `
            SELECT o.*, u.username, u.email, u.phone
            FROM orders o
            JOIN users u ON o.user_id = u.id
            WHERE o.id = ? AND o.user_id = ?
        `;
        const results = await this.db.query(sql, [orderId, userId]);
        return results[0] || null;
    }
}

module.exports = new OrderRepository();
