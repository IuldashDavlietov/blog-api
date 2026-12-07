import type { authenticate } from '../../middlewares/authentication.middleware.js';
import type { BlogCommentGuard } from '../blogs/blog.service.js';
import { CommentController } from './comment.controller.js';
import type { ICommentRepository } from './comment.repository.js';
import { createCommentRouter } from './comment.route.js';
import { CommentService } from './comment.service.js';

export function createCommentModule(
    generateId: () => string,
    authMiddleware: ReturnType<typeof authenticate>,
    repository: ICommentRepository,
    blogGuard: BlogCommentGuard
) {
    const service = new CommentService(repository, blogGuard, generateId);
    return { router: createCommentRouter(new CommentController(service), authMiddleware) };
}
