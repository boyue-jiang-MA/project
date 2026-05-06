/**
 * 优惠券仓储
 */

const BaseRepository = require('./BaseRepository');

class CouponRepository extends BaseRepository {
    constructor() {
        super('coupons');
    }

    async findByCode(code) {
        const sql = `SELECT * FROM ?? WHERE code = ? AND used = 0`;
        const results = await this.db.query(sql, [this.tableName, code]);
        return results[0] || null;
    }

    async markAsUsed(couponId, userId) {
        const sql = `UPDATE ?? SET used = 1, used_by = ?, used_at = NOW() WHERE id = ? AND used = 0`;
        const result = await this.db.query(sql, [this.tableName, userId, couponId]);
        return result.affectedRows > 0;
    }
}

module.exports = new CouponRepository();
