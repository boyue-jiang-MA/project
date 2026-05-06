/**
 * 订单明细仓储
 */

const BaseRepository = require('./BaseRepository');

class OrderItemRepository extends BaseRepository {
    constructor() {
        super('order_items');
    }

    async findByOrderId(orderId) {
        return await this.findAll({ order_id: orderId });
    }

    async createBatch(items) {
        if (!items || items.length === 0) return [];

        const sql = `INSERT INTO order_items (order_id, product_id, product_name, price, quantity, subtotal) VALUES ?`;
        const values = items.map(item => [
            item.orderId,
            item.productId,
            item.name,
            item.price,
            item.quantity,
            item.subtotal
        ]);

        return await this.db.query(sql, [values]);
    }
}

module.exports = new OrderItemRepository();
