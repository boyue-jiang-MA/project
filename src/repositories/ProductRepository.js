/**
 * 商品仓储
 * 重构目标: 添加乐观锁支持，消除 SQL 注入
 */

const BaseRepository = require('./BaseRepository');

class ProductRepository extends BaseRepository {
    constructor() {
        super('products');
    }

    async findByCategory(category, options = {}) {
        return await this.findAll({ category }, options);
    }

    async search(keyword) {
        const sql = `SELECT * FROM ?? WHERE name LIKE ? OR description LIKE ?`;
        const searchPattern = `%${keyword}%`;
        return await this.db.query(sql, [this.tableName, searchPattern, searchPattern]);
    }

    async updateStock(productId, quantity, operation) {
        let sql;
        if (operation === 'decrease') {
            sql = `UPDATE ?? SET stock = stock - ? WHERE id = ? AND stock >= ?`;
        } else {
            sql = `UPDATE ?? SET stock = stock + ? WHERE id = ?`;
        }

        const params = operation === 'decrease'
            ? [this.tableName, quantity, productId, quantity]
            : [this.tableName, quantity, productId];

        const result = await this.db.query(sql, params);
        return result.affectedRows > 0;
    }

    async batchUpdatePrice(category, percentChange, priceRules = {}) {
        const products = await this.findByCategory(category);
        let updatedCount = 0;

        for (const product of products) {
            let newPrice = product.price * (1 + percentChange / 100);

            // 应用价格规则
            if (priceRules.min && newPrice < priceRules.min) newPrice = priceRules.min;
            if (priceRules.max && newPrice > priceRules.max) newPrice = priceRules.max;

            const updated = await this.update(product.id, { price: newPrice });
            if (updated) updatedCount++;
        }

        return updatedCount;
    }
}

module.exports = new ProductRepository();
