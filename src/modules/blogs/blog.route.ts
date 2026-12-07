import { Router } from 'express';
import type { authenticate } from '../../middlewares/authentication.middleware.js';
import { authorize } from '../../middlewares/authorization.middleware.js';
import { queryMiddleware } from '../../middlewares/query.middleware.js';
import { validateObjectId } from '../../middlewares/validation.middleware.js';
import type { BlogController } from './blog.controller.js';
import { blogListQuerySchema } from './blog.validation.js';

export function createBlogRouter(controller: BlogController, authMiddleware: ReturnType<typeof authenticate>) {
    const router = Router();
    router.use(authMiddleware);
    router.param('id', validateObjectId);

    router.get('/', authorize('read:blogs'), queryMiddleware(blogListQuerySchema), controller.getAll);
    router.get('/:id', authorize('read:blogs'), controller.getById);
    router.post('/', authorize('create:blogs'), controller.create);
    router.patch('/:id', authorize('update:blogs'), controller.update);
    router.delete('/:id', authorize('delete:blogs'), controller.delete);

    return router;
}
