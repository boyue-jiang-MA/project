/**
 * 应用入口 - 重构后
 * 重构前: 直接实例化所有服务，无依赖注入
 * 重构后: 使用依赖注入容器，统一初始化
 */

const http = require('http');
const config = require('./config');

// 核心基础设施
const Logger = require('./core/Logger');
const { handleError } = require('./core/ErrorHandler');

// 通知渠道
const { NotificationManager } = require('./channels/NotificationManager');
const SmsChannel = require('./channels/SmsChannel');
const EmailChannel = require('./channels/EmailChannel');
const PushChannel = require('./channels/PushChannel');

// 业务服务
const OrderService = require('./services/OrderService');
const UserService = require('./services/UserService');
const ProductService = require('./services/ProductService');
const PaymentService = require('./services/PaymentService');

const logger = new Logger('App');

// 依赖注入容器
function createContainer() {
    // 1. 初始化通知管理器
    const notificationManager = new NotificationManager();
    notificationManager.registerChannel('sms', new SmsChannel());
    notificationManager.registerChannel('email', new EmailChannel());
    notificationManager.registerChannel('push', new PushChannel());

    // 2. 初始化业务服务 (注入依赖)
    const productService = new ProductService();

    const paymentService = new PaymentService({ notificationManager });

    const userService = new UserService({ notificationManager });

    const orderService = new OrderService({
        productService,
        paymentService,
        notificationManager
    });

    return {
        orderService,
        userService,
        productService,
        paymentService,
        notificationManager
    };
}

// 路由处理
function createRouter(container) {
    const routes = {
        'POST /api/orders': async (body) => {
            return await container.orderService.createOrder(
                body.userId, body.items, body.couponCode,
                body.address, body.paymentMethod
            );
        },
        'POST /api/orders/cancel': async (body) => {
            return await container.orderService.cancelOrder(
                body.orderId, body.userId, body.reason
            );
        },
        'GET /api/orders/:id': async (body, params) => {
            return await container.orderService.getOrderDetail(params.id, body.userId);
        },
        'POST /api/users/register': async (body) => {
            return await container.userService.register(
                body.username, body.password, body.email, body.phone
            );
        },
        'POST /api/users/login': async (body) => {
            return await container.userService.login(body.username, body.password);
        },
        'GET /api/users/profile': async (body) => {
            return await container.userService.getProfile(body.userId);
        },
        'GET /api/products': async (body, params, query) => {
            return await container.productService.getProducts(
                query.category,
                parseInt(query.page || '1'),
                parseInt(query.pageSize || '10')
            );
        },
        'GET /api/products/search': async (body, params, query) => {
            return await container.productService.searchProducts(query.keyword);
        },
        'POST /api/payment/create': async (body) => {
            return await container.paymentService.createPayment(
                body.orderNo, body.amount, body.method, body.userId
            );
        }
    };

    return routes;
}

// HTTP 服务器
function createServer(container) {
    const routes = createRouter(container);

    const server = http.createServer(async (req, res) => {
        const url = new URL(req.url, `http://${req.headers.host}`);
        const method = req.method;

        try {
            // 解析请求体
            const body = method === 'POST' ? await getRequestBody(req) : {};

            // 匹配路由
            const routeKey = `${method} ${url.pathname}`;
            const handler = routes[routeKey];

            if (handler) {
                const query = Object.fromEntries(url.searchParams);
                const result = await handler(body, {}, query);
                res.writeHead(200, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify(result));
            } else {
                res.writeHead(404, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ error: 'Not Found', code: 'NOT_FOUND' }));
            }
        } catch (error) {
            const { statusCode, body: errorBody } = handleError(error, logger);
            res.writeHead(statusCode, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify(errorBody));
        }
    });

    return server;
}

// 辅助函数
function getRequestBody(req) {
    return new Promise((resolve, reject) => {
        let body = '';
        req.on('data', chunk => body += chunk);
        req.on('end', () => {
            try {
                resolve(body ? JSON.parse(body) : {});
            } catch (e) {
                reject(new Error('Invalid JSON'));
            }
        });
        req.on('error', reject);
    });
}

// 启动应用
function start() {
    logger.info('正在启动应用...');

    const container = createContainer();
    const server = createServer(container);

    const PORT = config.server.port;
    server.listen(PORT, () => {
        logger.info('应用启动成功', { port: PORT });
    });

    // 优雅关闭
    process.on('SIGTERM', async () => {
        logger.info('收到 SIGTERM 信号，正在关闭...');
        server.close();
        process.exit(0);
    });

    return server;
}

// 导出 (支持测试)
module.exports = { createContainer, createServer, start };

// 直接启动
if (require.main === module) {
    start();
}
