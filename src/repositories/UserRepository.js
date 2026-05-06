/**
 * 用户仓储
 * 重构目标: 消除 UserService 中的 SQL 注入
 */

const BaseRepository = require('./BaseRepository');

class UserRepository extends BaseRepository {
    constructor() {
        super('users');
    }

    async findByUsername(username) {
        const sql = `SELECT * FROM ?? WHERE username = ?`;
        const results = await this.db.query(sql, [this.tableName, username]);
        return results[0] || null;
    }

    async findByEmail(email) {
        const sql = `SELECT * FROM ?? WHERE email = ?`;
        const results = await this.db.query(sql, [this.tableName, email]);
        return results[0] || null;
    }

    async updateLastLogin(userId) {
        const sql = `UPDATE ?? SET last_login = NOW() WHERE id = ?`;
        return await this.db.query(sql, [this.tableName, userId]);
    }

    async updateBalance(userId, amount) {
        const sql = `UPDATE ?? SET balance = balance + ? WHERE id = ? AND balance + ? >= 0`;
        const result = await this.db.query(sql, [this.tableName, amount, userId, amount]);
        return result.affectedRows > 0;
    }

    async getProfile(userId) {
        const sql = `SELECT id, username, email, phone, vip_level, balance, status, created_at FROM ?? WHERE id = ?`;
        const results = await this.db.query(sql, [this.tableName, userId]);
        return results[0] || null;
    }
}

module.exports = new UserRepository();
