/**
 * BaseRepository 单元测试
 * 验证参数化查询是否正确实现
 */

const BaseRepository = require('../../src/repositories/BaseRepository');

// Mock 数据库
jest.mock('../../src/core/Database', () => ({
    query: jest.fn()
}));

const db = require('../../src/core/Database');

describe('BaseRepository', () => {
    let repo;

    beforeEach(() => {
        repo = new BaseRepository('test_table');
        jest.clearAllMocks();
    });

    describe('findById', () => {
        it('应该使用参数化查询', async () => {
            const mockResult = [{ id: 1, name: 'test' }];
            db.query.mockResolvedValue(mockResult);

            const result = await repo.findById(1);

            expect(db.query).toHaveBeenCalledWith(
                'SELECT * FROM ?? WHERE id = ?',
                ['test_table', 1]
            );
            expect(result).toEqual(mockResult[0]);
        });

        it('当记录不存在时返回 null', async () => {
            db.query.mockResolvedValue([]);

            const result = await repo.findById(999);

            expect(result).toBeNull();
        });
    });

    describe('findAll', () => {
        it('应该构建正确的条件查询', async () => {
            db.query.mockResolvedValue([]);

            await repo.findAll({ status: 'active', type: 'premium' });

            expect(db.query).toHaveBeenCalledWith(
                expect.stringContaining('AND ?? = ?'),
                expect.arrayContaining(['test_table', 'status', 'active', 'type', 'premium'])
            );
        });

        it('应该支持分页选项', async () => {
            db.query.mockResolvedValue([]);

            await repo.findAll({}, { limit: 10, offset: 20 });

            expect(db.query).toHaveBeenCalledWith(
                expect.stringContaining('LIMIT ?'),
                expect.arrayContaining([10, 20])
            );
        });
    });

    describe('create', () => {
        it('应该使用参数化插入', async () => {
            db.query.mockResolvedValue({ insertId: 42 });

            const result = await repo.create({ name: 'test', value: 123 });

            expect(db.query).toHaveBeenCalledWith(
                'INSERT INTO ?? (??) VALUES (?)',
                ['test_table', ['name', 'value'], ['test', 123]]
            );
            expect(result).toBe(42);
        });
    });

    describe('update', () => {
        it('应该使用参数化更新', async () => {
            db.query.mockResolvedValue({ affectedRows: 1 });

            const result = await repo.update(1, { name: 'updated' });

            expect(db.query).toHaveBeenCalledWith(
                'UPDATE ?? SET ? WHERE id = ?',
                ['test_table', { name: 'updated' }, 1]
            );
            expect(result).toBe(true);
        });
    });
});
