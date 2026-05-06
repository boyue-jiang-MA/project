/**
 * 支付仓储
 */

const BaseRepository = require('./BaseRepository');

class PaymentRepository extends BaseRepository {
    constructor() {
        super('payments');
    }

    async findByPaymentNo(paymentNo) {
        const sql = `SELECT * FROM ?? WHERE payment_no = ?`;
        const results = await this.db.query(sql, [this.tableName, paymentNo]);
        return results[0] || null;
    }

    async findByOrderNo(orderNo) {
        const sql = `SELECT * FROM ?? WHERE order_no = ?`;
        const results = await this.db.query(sql, [this.tableName, orderNo]);
        return results[0] || null;
    }

    async createPayment(paymentData) {
        const sql = `INSERT INTO payments (payment_no, order_no, amount, method, status, created_at)
            VALUES (?, ?, ?, ?, 'pending', NOW())`;
        const result = await this.db.query(sql, [
            paymentData.paymentNo,
            paymentData.orderNo,
            paymentData.amount,
            paymentData.method
        ]);
        return result.insertId;
    }

    async updateStatus(paymentNo, status) {
        const sql = `UPDATE ?? SET status = ?, paid_at = NOW() WHERE payment_no = ?`;
        return await this.db.query(sql, [this.tableName, status, paymentNo]);
    }
}

module.exports = new PaymentRepository();
