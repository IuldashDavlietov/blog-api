import { Router } from 'express';
import type { authenticate } from '../../middlewares/authentication.middleware.js';
import { authorize } from '../../middlewares/authorization.middleware.js';
import { queryMiddleware } from '../../middlewares/query.middleware.js';
import { validateObjectId } from '../../middlewares/validation.middleware.js';
import type { CommentController } from './comment.controller.js';
import { commentListQuerySchema } from './comment.validation.js';

export function createCommentRouter(controller: CommentController, authMiddleware: ReturnType<typeof authenticate>) {
    const router = Router();
    router.use(authMiddleware);
    router.param('id', validateObjectId);

    router.get('/', authorize('read:comments'), queryMiddleware(commentListQuerySchema), controller.getAll);
    router.get('/:id', authorize('read:comments'), controller.getById);
    router.post('/', authorize('create:comments'), controller.create);
    router.patch('/:id', authorize('update:comments'), controller.update);
    router.delete('/:id', authorize('delete:comments'), controller.delete);

    return router;
}
