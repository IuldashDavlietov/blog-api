import type { authenticate } from '../../middlewares/authentication.middleware.js';
import { CategoryController } from './category.controller.js';
import { MongoCategoryRepository } from './category.repository.js';
import type { BlogCategoryReferences, CategoryExistence, CategoryWriteGuard } from './category.repository.js';
import { createCategoryRouter } from './category.route.js';
import { CategoryService } from './category.service.js';

export function createCategoryModule(
    generateId: () => string,
    authMiddleware: ReturnType<typeof authenticate>,
    blogReferences: BlogCategoryReferences
) {
    const repository = new MongoCategoryRepository(blogReferences);
    const service = new CategoryService(repository, generateId);
    const controller = new CategoryController(service);
    const categoryLookup: CategoryExistence = repository;
    const categoryWriteGuard: CategoryWriteGuard = repository;
    return { router: createCategoryRouter(controller, authMiddleware), categoryLookup, categoryWriteGuard };
}
