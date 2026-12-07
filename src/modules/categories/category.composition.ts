import type { authenticate } from '../../middlewares/authentication.middleware.js';
import { CategoryController } from './category.controller.js';
import { MongoCategoryRepository } from './category.repository.js';
import type { CategoryExistence } from './category.repository.js';
import { createCategoryRouter } from './category.route.js';
import { CategoryService } from './category.service.js';

export function createCategoryModule(
    generateId: () => string,
    authMiddleware: ReturnType<typeof authenticate>
) {
    const repository = new MongoCategoryRepository();
    const service = new CategoryService(repository, generateId);
    const controller = new CategoryController(service);
    const categoryLookup: CategoryExistence = repository;
    return { router: createCategoryRouter(controller, authMiddleware), categoryLookup };
}
