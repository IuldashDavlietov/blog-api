import { NotFoundError } from '../../shared/error/app.errors.js';
import { Category } from './category.entity.js';
import type { ICategoryRepository } from './category.repository.js';
import type { CategoryListQuery } from './category.validation.js';

export class CategoryService {
    constructor(
        private readonly repository: ICategoryRepository,
        private readonly generateId: () => string
    ) {}

    public async getById(id: string) {
        const category = await this.repository.findById(id);
        if (!category) {
            throw new NotFoundError('Category not found');
        }
        return category;
    }

    public async getAll(query: CategoryListQuery) {
        const { items, total } = await this.repository.findAll(query);
        return {
            items,
            pagination: { page: query.page, limit: query.limit, total, totalPages: Math.ceil(total / query.limit) }
        };
    }

    public create(name: string) {
        return this.repository.create(new Category(this.generateId(), name));
    }

    public updateName(id: string, name: string) {
        return this.repository.updateName(new Category(id, name));
    }

    public delete(id: string) {
        return this.repository.delete(id);
    }
}
