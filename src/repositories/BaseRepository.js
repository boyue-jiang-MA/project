/**
 * 基础仓储类
 * 重构目标: 消除 SQL 注入，统一数据访问模式
 * 应用模式: Repository Pattern + 参数化查询
 */

const db = require('../core/Database');
const Logger = require('../core/Logger');

class BaseRepository {
    constructor(tableName) {
        this.tableName = tableName;
        this.db = db;
        this.logger = new Logger(`${tableName}Repository`);
    }

    async findById(id) {
        const sql = `SELECT * FROM ?? WHERE id = ?`;
        const results = await this.db.query(sql, [this.tableName, id]);
        return results[0] || null;
    }

    async findAll(conditions = {}, options = {}) {
        let sql = `SELECT * FROM ?? WHERE 1=1`;
        const params = [this.tableName];

        for (const [key, value] of Object.entries(conditions)) {
            sql += ` AND ?? = ?`;
            params.push(key, value);
        }

        if (options.orderBy) {
            sql += ` ORDER BY ?? ${options.orderDesc ? 'DESC' : 'ASC'}`;
            params.push(options.orderBy);
        }

        if (options.limit) {
            sql += ` LIMIT ?`;
            params.push(options.limit);

            if (options.offset) {
                sql += ` OFFSET ?`;
                params.push(options.offset);
            }
        }

        return await this.db.query(sql, params);
    }

    async count(conditions = {}) {
        let sql = `SELECT COUNT(*) as total FROM ?? WHERE 1=1`;
        const params = [this.tableName];

        for (const [key, value] of Object.entries(conditions)) {
            sql += ` AND ?? = ?`;
            params.push(key, value);
        }

        const result = await this.db.query(sql, params);
        return result[0].total;
    }

    async create(data) {
        const fields = Object.keys(data);
        const values = Object.values(data);

        const sql = `INSERT INTO ?? (??) VALUES (?)`;
        const result = await this.db.query(sql, [this.tableName, fields, values]);

        this.logger.info('记录创建', { id: result.insertId });
        return result.insertId;
    }

    async update(id, data) {
        const sql = `UPDATE ?? SET ? WHERE id = ?`;
        const result = await this.db.query(sql, [this.tableName, data, id]);

        this.logger.info('记录更新', { id, affectedRows: result.affectedRows });
        return result.affectedRows > 0;
    }

    async delete(id) {
        const sql = `DELETE FROM ?? WHERE id = ?`;
        const result = await this.db.query(sql, [this.tableName, id]);

        this.logger.info('记录删除', { id, affectedRows: result.affectedRows });
        return result.affectedRows > 0;
    }

    async exists(conditions) {
        const count = await this.count(conditions);
        return count > 0;
    }
}

module.exports = BaseRepository;
