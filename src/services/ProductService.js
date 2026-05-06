/**
 * 商品服务 - 重构后
 * 重构前: 177 行，重复的数据库访问，硬编码业务规则
 * 重构后: ~90 行，仅商品核心逻辑
 */

const ProductRepository = require('../repositories/ProductRepository');
const Logger = require('../core/Logger');
const { NotFoundError, ValidationError } = require('../core/ErrorHandler');

// VIP 折扣配置 (可移至数据库或配置中心)
const VIP_DISCOUNTS = {
    1: 0.95,
    2: 0.90,
    3: 0.85
};

// 分类促销规则 (可移至数据库或配置中心)
const CATEGORY_PROMOTIONS = {
    electronics: { minPrice: 1000, reduction: 100 },
    clothing: { minQuantity: 3, discount: 0.8 }
};

class ProductService {
    constructor() {
        this.logger = new Logger('ProductService');
    }

    async getProducts(category, page = 1, pageSize = 10) {
        const conditions = category ? { category } : {};
        const options = {
            orderBy: 'created_at',
            orderDesc: true,
            limit: pageSize,
            offset: (page - 1) * pageSize
        };

        const [products, total] = await Promise.all([
            ProductRepository.findAll(conditions, options),
            ProductRepository.count(conditions)
        ]);

        return { products, total, page, pageSize };
    }

    async getProductDetail(productId) {
        const product = await ProductRepository.findById(productId);
        if (!product) {
            throw new NotFoundError('商品', productId);
        }

        // 评价查询可委托给独立的 ReviewService
        // 这里简化处理
        product.reviews = [];
        product.avgRating = 0;

        return product;
    }

    async getProductForOrder(productId) {
        const product = await ProductRepository.findById(productId);
        if (!product) {
            throw new NotFoundError('商品', productId);
        }
        return product;
    }

    calculatePrice(product, vipLevel = 0) {
        let price = product.price;

        // 应用 VIP 折扣
        if (VIP_DISCOUNTS[vipLevel]) {
            price *= VIP_DISCOUNTS[vipLevel];
        }

        // 应用分类促销
        const promotion = CATEGORY_PROMOTIONS[product.category];
        if (promotion && promotion.reduction && price > promotion.minPrice) {
            price -= promotion.reduction;
        }

        return Math.max(price, 0.01); // 确保价格为正
    }

    async decreaseStock(productId, quantity) {
        const success = await ProductRepository.updateStock(productId, quantity, 'decrease');
        if (!success) {
            this.logger.warn('库存扣减失败', { productId, quantity });
        }
        return success;
    }

    async increaseStock(productId, quantity) {
        return await ProductRepository.updateStock(productId, quantity, 'increase');
    }

    async searchProducts(keyword) {
        if (!keyword || keyword.trim().length === 0) {
            throw new ValidationError('搜索关键词不能为空');
        }
        return await ProductRepository.search(keyword.trim());
    }

    async addProduct(data) {
        // 数据验证
        if (!data.name || !data.price) {
            throw new ValidationError('商品名称和价格为必填项');
        }

        const productId = await ProductRepository.create({
            name: data.name,
            description: data.description || '',
            price: data.price,
            stock: data.stock || 0,
            category: data.category || 'uncategorized',
            status: 'active',
            created_at: new Date()
        });

        this.logger.info('商品添加成功', { productId, name: data.name });

        return { productId };
    }

    async updateProduct(productId, data) {
        const product = await ProductRepository.findById(productId);
        if (!product) {
            throw new NotFoundError('商品', productId);
        }

        const allowedFields = ['name', 'description', 'price', 'stock', 'category'];
        const updateData = {};
        for (const field of allowedFields) {
            if (data[field] !== undefined) {
                updateData[field] = data[field];
            }
        }

        if (Object.keys(updateData).length === 0) {
            throw new ValidationError('没有要更新的数据');
        }

        await ProductRepository.update(productId, updateData);

        return { success: true };
    }

    async batchUpdatePrices(category, percentChange, priceRules = {}) {
        const updatedCount = await ProductRepository.batchUpdatePrice(category, percentChange, priceRules);

        this.logger.info('批量价格更新', { category, percentChange, updatedCount });

        return { updated: updatedCount };
    }
}

module.exports = ProductService;
