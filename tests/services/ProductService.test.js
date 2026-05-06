/**
 * ProductService 单元测试
 */

jest.mock('../../src/repositories/ProductRepository');
jest.mock('../../src/core/Logger', () => {
    return jest.fn().mockImplementation(() => ({
        info: jest.fn(),
        warn: jest.fn(),
        error: jest.fn(),
        debug: jest.fn()
    }));
});

const ProductService = require('../../src/services/ProductService');
const ProductRepository = require('../../src/repositories/ProductRepository');

describe('ProductService', () => {
    let productService;

    beforeEach(() => {
        productService = new ProductService();
        jest.clearAllMocks();
    });

    describe('calculatePrice', () => {
        const baseProduct = { id: 1, price: 1000, category: 'electronics' };

        it('普通用户不应享受折扣', () => {
            const price = productService.calculatePrice(baseProduct, 0);
            expect(price).toBe(1000);
        });

        it('VIP1 应享受 95 折', () => {
            const price = productService.calculatePrice(baseProduct, 1);
            expect(price).toBe(950);
        });

        it('VIP2 应享受 9 折', () => {
            const price = productService.calculatePrice(baseProduct, 2);
            expect(price).toBe(900);
        });

        it('VIP3 应享受 85 折', () => {
            const price = productService.calculatePrice(baseProduct, 3);
            expect(price).toBe(850);
        });

        it('电子产品满 1000 应减 100', () => {
            const price = productService.calculatePrice(baseProduct, 0);
            expect(price).toBe(900); // 1000 - 100
        });
    });

    describe('getProducts', () => {
        it('应该返回分页结果', async () => {
            const mockProducts = [{ id: 1 }, { id: 2 }];
            ProductRepository.findAll.mockResolvedValue(mockProducts);
            ProductRepository.count.mockResolvedValue(10);

            const result = await productService.getProducts('electronics', 1, 2);

            expect(result.products).toEqual(mockProducts);
            expect(result.total).toBe(10);
            expect(result.page).toBe(1);
            expect(result.pageSize).toBe(2);
        });
    });

    describe('decreaseStock', () => {
        it('应该调用仓储层的库存扣减', async () => {
            ProductRepository.updateStock.mockResolvedValue(true);

            const result = await productService.decreaseStock(1, 5);

            expect(result).toBe(true);
            expect(ProductRepository.updateStock).toHaveBeenCalledWith(1, 5, 'decrease');
        });

        it('库存不足时应返回 false', async () => {
            ProductRepository.updateStock.mockResolvedValue(false);

            const result = await productService.decreaseStock(1, 100);

            expect(result).toBe(false);
        });
    });

    describe('searchProducts', () => {
        it('应该调用仓储层的搜索', async () => {
            const mockResults = [{ id: 1, name: 'Test' }];
            ProductRepository.search.mockResolvedValue(mockResults);

            const result = await productService.searchProducts('test');

            expect(result).toEqual(mockResults);
            expect(ProductRepository.search).toHaveBeenCalledWith('test');
        });

        it('空关键词应抛出验证错误', async () => {
            await expect(productService.searchProducts('')).rejects.toThrow('搜索关键词不能为空');
        });
    });
});
