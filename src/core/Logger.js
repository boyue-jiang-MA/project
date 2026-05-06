/**
 * 统一日志服务
 * 重构目标: 消除 6 个文件各自 fs.appendFileSync 的问题
 * 应用模式: 结构化日志 + 依赖注入
 */

const fs = require('fs');
const path = require('path');
const config = require('../config');

const LOG_LEVELS = {
    DEBUG: 0,
    INFO: 1,
    WARN: 2,
    ERROR: 3
};

class Logger {
    constructor(module, options = {}) {
        this.module = module;
        this.level = LOG_LEVELS[options.level || config.logging.level || 'INFO'];
        this.logDir = options.logDir || config.logging.dir || './logs';
        this.enableConsole = options.enableConsole !== false;
        this.enableFile = options.enableFile !== false;

        if (this.enableFile && !fs.existsSync(this.logDir)) {
            fs.mkdirSync(this.logDir, { recursive: true });
        }
    }

    _formatMessage(level, action, data = {}) {
        return {
            timestamp: new Date().toISOString(),
            level,
            module: this.module,
            action,
            ...data
        };
    }

    _write(level, action, data) {
        if (LOG_LEVELS[level] < this.level) return;

        const entry = this._formatMessage(level, action, data);
        const logLine = JSON.stringify(entry);

        if (this.enableConsole) {
            const consoleMethod = level === 'ERROR' ? 'error' : level === 'WARN' ? 'warn' : 'log';
            console[consoleMethod](`[${level}] [${this.module}] ${action}`, data);
        }

        if (this.enableFile) {
            const logFile = path.join(this.logDir, `${this.module.toLowerCase()}.log`);
            fs.appendFileSync(logFile, logLine + '\n');
        }

        return entry;
    }

    info(action, data) {
        return this._write('INFO', action, data);
    }

    warn(action, data) {
        return this._write('WARN', action, data);
    }

    error(action, data) {
        return this._write('ERROR', action, data);
    }

    debug(action, data) {
        return this._write('DEBUG', action, data);
    }
}

module.exports = Logger;
