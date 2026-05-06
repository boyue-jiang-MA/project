/**
 * 数据库连接管理器
 * 重构目标: 消除 5 个模块各自创建连接的问题
 * 应用模式: 单例 + 连接池
 */

const mysql = require('mysql');
const config = require('../config');

class Database {
    constructor() {
        this.pool = null;
    }

    static getInstance() {
        if (!Database.instance) {
            Database.instance = new Database();
        }
        return Database.instance;
    }

    initialize() {
        if (this.pool) return;

        this.pool = mysql.createPool({
            host: config.database.host,
            user: config.database.user,
            password: config.database.password,
            database: config.database.name,
            port: config.database.port,
            connectionLimit: config.database.poolSize || 10,
            waitForConnections: true,
            queueLimit: 0
        });

        console.log('[Database] 连接池已初始化');
    }

    query(sql, params = []) {
        return new Promise((resolve, reject) => {
            if (!this.pool) {
                this.initialize();
            }

            this.pool.query(sql, params, (err, results) => {
                if (err) {
                    console.error('[Database] 查询错误:', err.message);
                    reject(err);
                } else {
                    resolve(results);
                }
            });
        });
    }

    async close() {
        if (this.pool) {
            await new Promise((resolve, reject) => {
                this.pool.end(err => {
                    if (err) reject(err);
                    else resolve();
                });
            });
            this.pool = null;
            console.log('[Database] 连接池已关闭');
        }
    }
}

module.exports = Database.getInstance();
