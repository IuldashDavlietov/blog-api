import { Router } from 'express';
import type { authenticate } from '../../middlewares/authentication.middleware.js';
import { authorize } from '../../middlewares/authorization.middleware.js';
import { queryMiddleware } from '../../middlewares/query.middleware.js';
import { validateObjectId } from '../../middlewares/validation.middleware.js';
import type { CategoryController } from './category.controller.js';
import { categoryListQuerySchema } from './category.validation.js';

export function createCategoryRouter(
    controller: CategoryController,
    authMiddleware: ReturnType<typeof authenticate>
) {
    const router = Router();
    router.use(authMiddleware);
    router.param('id', validateObjectId);

    router.get('/', authorize('read:categories'), queryMiddleware(categoryListQuerySchema), controller.getAll);
    router.get('/:id', authorize('read:categories'), controller.getById);
    router.post('/', authorize('create:categories'), controller.create);
    router.patch('/:id', authorize('update:categories'), controller.updateName);
    router.delete('/:id', authorize('delete:categories'), controller.delete);

    return router;
}
