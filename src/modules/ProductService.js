/**
 * 商品服务 - 遗留代码
 * 问题：重复的数据库访问，硬编码业务规则，与订单服务紧耦合
 */
const mysql = require('mysql');
const axios = require('axios');

// 重复的配置 - 技术债 #22
const DB_HOST = '192.168.1.100';
const DB_USER = 'root';
const DB_PASS = 'password123';

class ProductService {
    constructor() {
        // 重复的数据库连接 - 技术债 #23
        this.db = mysql.createConnection({
            host: DB_HOST,
            user: DB_USER,
            password: DB_PASS,
            database: 'ecommerce'
        });
        this.db.connect();
    }

    // 重复的Promise包装器 - 技术债 #24
    query(sql) {
        return new Promise((resolve, reject) => {
            this.db.query(sql, (err, results) => {
                if (err) reject(err);
                else resolve(results);
            });
        });
    }

    async getProducts(category, page, pageSize) {
        console.log('查询商品列表...');

        let query = "SELECT * FROM products WHERE 1=1";

        if (category) {
            query += " AND category = '" + category + "'";
        }

        query += ` ORDER BY created_at DESC LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}`;

        const products = await this.query(query);

        // 查询总数
        let countQuery = "SELECT COUNT(*) as total FROM products WHERE 1=1";
        if (category) {
            countQuery += " AND category = '" + category + "'";
        }
        const countResult = await this.query(countQuery);

        return {
            products,
            total: countResult[0].total,
            page,
            pageSize
        };
    }

    async getProductDetail(productId) {
        const query = "SELECT * FROM products WHERE id = " + productId;
        const products = await this.query(query);

        if (products.length === 0) {
            throw new Error('商品不存在');
        }

        const product = products[0];

        // 查询评价 - 与评价表耦合
        const reviewQuery = "SELECT r.*, u.username FROM reviews r JOIN users u ON r.user_id = u.id WHERE r.product_id = " + productId + " ORDER BY r.created_at DESC LIMIT 10";
        const reviews = await this.query(reviewQuery);

        product.reviews = reviews;

        // 计算平均评分 - 应该在数据库层处理
        if (reviews.length > 0) {
            let totalRating = 0;
            for (const review of reviews) {
                totalRating += review.rating;
            }
            product.avgRating = totalRating / reviews.length;
        } else {
            product.avgRating = 0;
        }

        return product;
    }

    async updateStock(productId, quantity, operation) {
        console.log('更新库存...');

        // 无乐观锁，可能超卖 - 技术债 #25
        let query;
        if (operation === 'decrease') {
            query = `UPDATE products SET stock = stock - ${quantity} WHERE id = ${productId} AND stock >= ${quantity}`;
        } else if (operation === 'increase') {
            query = `UPDATE products SET stock = stock + ${quantity} WHERE id = ${productId}`;
        }

        const result = await this.query(query);

        if (operation === 'decrease' && result.affectedRows === 0) {
            throw new Error('库存不足');
        }

        return { success: true };
    }

    async searchProducts(keyword) {
        // SQL注入风险
        const query = `SELECT * FROM products WHERE name LIKE '%${keyword}%' OR description LIKE '%${keyword}%'`;
        return await this.query(query);
    }

    async addProduct(data) {
        // 直接SQL拼接
        const query = `INSERT INTO products (name, description, price, stock, category, status, created_at)
            VALUES ('${data.name}', '${data.description}', ${data.price}, ${data.stock}, '${data.category}', 'active', NOW())`;

        const result = await this.query(query);

        // 记录日志 - 重复的日志模式
        const fs = require('fs');
        const logEntry = `${new Date().toISOString()} | PRODUCT_ADDED | ${result.insertId} | ${data.name}\n`;
        fs.appendFileSync('/var/log/products.log', logEntry);

        return { productId: result.insertId };
    }

    async updateProduct(productId, data) {
        // 动态SQL拼接
        let updateParts = [];
        if (data.name) updateParts.push(`name = '${data.name}'`);
        if (data.description) updateParts.push(`description = '${data.description}'`);
        if (data.price) updateParts.push(`price = ${data.price}`);
        if (data.stock !== undefined) updateParts.push(`stock = ${data.stock}`);
        if (data.category) updateParts.push(`category = '${data.category}'`);

        if (updateParts.length === 0) {
            throw new Error('没有要更新的数据');
        }

        const query = `UPDATE products SET ${updateParts.join(', ')} WHERE id = ${productId}`;
        await this.query(query);

        return { success: true };
    }

    // 批量更新价格 - 硬编码业务规则
    async batchUpdatePrices(category, percentChange) {
        console.log('批量更新价格...');

        // 查询该分类所有商品
        const query = "SELECT * FROM products WHERE category = '" + category + "'";
        const products = await this.query(query);

        for (const product of products) {
            let newPrice = product.price * (1 + percentChange / 100);

            // 硬编码价格规则 - 技术债 #26
            if (newPrice < 1) newPrice = 1;
            if (newPrice > 99999) newPrice = 99999;
            if (category === 'luxury' && newPrice < 1000) newPrice = 1000;

            const updateQuery = `UPDATE products SET price = ${newPrice} WHERE id = ${product.id}`;
            await this.query(updateQuery);
        }

        return { updated: products.length };
    }
}

module.exports = new ProductService();
