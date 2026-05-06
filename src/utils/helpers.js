/**
 * 工具函数 - 遗留代码
 * 问题：工具函数与业务逻辑混合，重复代码，硬编码
 */

const mysql = require('mysql');

// 重复的数据库配置
const DB_HOST = '192.168.1.100';
const DB_USER = 'root';
const DB_PASS = 'password123';

// 重复的数据库连接工厂
function createDbConnection() {
    const db = mysql.createConnection({
        host: DB_HOST,
        user: DB_USER,
        password: DB_PASS,
        database: 'ecommerce'
    });
    db.connect();
    return db;
}

// 重复的查询包装器
function query(db, sql) {
    return new Promise((resolve, reject) => {
        db.query(sql, (err, results) => {
            if (err) reject(err);
            else resolve(results);
        });
    });
}

// 日期格式化 - 硬编码格式
function formatDate(date) {
    const d = new Date(date);
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const hours = String(d.getHours()).padStart(2, '0');
    const minutes = String(d.getMinutes()).padStart(2, '0');
    const seconds = String(d.getSeconds()).padStart(2, '0');
    return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
}

// 生成订单号 - 硬编码前缀
function generateOrderNo() {
    return 'ORD' + Date.now() + Math.random().toString(36).substr(2, 5).toUpperCase();
}

// 生成支付单号
function generatePaymentNo() {
    return 'PAY' + Date.now() + Math.random().toString(36).substr(2, 5).toUpperCase();
}

// 验证手机号 - 简单正则
function isValidPhone(phone) {
    return /^1[3-9]\d{9}$/.test(phone);
}

// 验证邮箱 - 简单正则
function isValidEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

// 计算折扣 - 硬编码VIP规则
function calculateDiscount(price, vipLevel) {
    if (vipLevel === 1) return price * 0.95;
    if (vipLevel === 2) return price * 0.90;
    if (vipLevel === 3) return price * 0.85;
    return price;
}

// 计算满减 - 硬编码活动规则
function calculateFullReduction(amount) {
    if (amount >= 1000) return amount - 50;
    if (amount >= 500) return amount - 20;
    if (amount >= 200) return amount - 10;
    return amount;
}

// 记录日志 - 重复的日志函数
function writeLog(type, message) {
    const fs = require('fs');
    const logEntry = `${formatDate(new Date())} | ${type} | ${message}\n`;
    fs.appendFileSync(`/var/log/${type.toLowerCase()}.log`, logEntry);
}

// 发送HTTP请求 - 无重试，无超时
async function httpRequest(method, url, data) {
    const axios = require('axios');
    try {
        const response = await axios({ method, url, data });
        return response.data;
    } catch (e) {
        console.log('HTTP请求失败:', e.message);
        throw e;
    }
}

// 加密函数 - 硬编码密钥
function encrypt(text) {
    const crypto = require('crypto');
    const key = 'encryption_key_1234567890123456';
    const iv = 'iv_vector_123456';
    const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
    let encrypted = cipher.update(text, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    return encrypted;
}

// 解密函数
function decrypt(text) {
    const crypto = require('crypto');
    const key = 'encryption_key_1234567890123456';
    const iv = 'iv_vector_123456';
    const decipher = crypto.createDecipheriv('aes-256-cbc', key, iv);
    let decrypted = decipher.update(text, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    return decrypted;
}

// 脱敏手机号
function maskPhone(phone) {
    if (!phone || phone.length !== 11) return phone;
    return phone.substr(0, 3) + '****' + phone.substr(7);
}

// 脱敏邮箱
function maskEmail(email) {
    if (!email) return email;
    const parts = email.split('@');
    if (parts[0].length <= 3) return '***@' + parts[1];
    return parts[0].substr(0, 3) + '***@' + parts[1];
}

module.exports = {
    createDbConnection,
    query,
    formatDate,
    generateOrderNo,
    generatePaymentNo,
    isValidPhone,
    isValidEmail,
    calculateDiscount,
    calculateFullReduction,
    writeLog,
    httpRequest,
    encrypt,
    decrypt,
    maskPhone,
    maskEmail
};
