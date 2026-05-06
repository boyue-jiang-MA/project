/**
 * 统一错误处理
 * 重构目标: 消除散乱的 try-catch 和不一致的错误响应
 */

class AppError extends Error {
    constructor(message, statusCode = 500, code = 'INTERNAL_ERROR') {
        super(message);
        this.statusCode = statusCode;
        this.code = code;
        this.isOperational = true;
    }
}

class ValidationError extends AppError {
    constructor(message) {
        super(message, 400, 'VALIDATION_ERROR');
    }
}

class NotFoundError extends AppError {
    constructor(resource, id) {
        super(`${resource} 不存在: ${id}`, 404, 'NOT_FOUND');
    }
}

class UnauthorizedError extends AppError {
    constructor(message = '未授权访问') {
        super(message, 401, 'UNAUTHORIZED');
    }
}

class ForbiddenError extends AppError {
    constructor(message = '权限不足') {
        super(message, 403, 'FORBIDDEN');
    }
}

function handleError(error, logger) {
    if (error.isOperational) {
        logger.warn('业务错误', {
            code: error.code,
            message: error.message
        });
        return {
            statusCode: error.statusCode,
            body: { error: error.message, code: error.code }
        };
    }

    logger.error('系统错误', {
        message: error.message,
        stack: error.stack
    });

    return {
        statusCode: 500,
        body: { error: '服务器内部错误', code: 'INTERNAL_ERROR' }
    };
}

module.exports = {
    AppError,
    ValidationError,
    NotFoundError,
    UnauthorizedError,
    ForbiddenError,
    handleError
};
