import type { authenticate } from '../../middlewares/authentication.middleware.js';
import type { CategoryWriteGuard } from '../categories/category.repository.js';
import { BlogController } from './blog.controller.js';
import type { IBlogRepository } from './blog.repository.js';
import { createBlogRouter } from './blog.route.js';
import { BlogService } from './blog.service.js';
import type { BlogCommentGuard, BlogVisibility } from './blog.service.js';

export function createBlogModule(
    generateId: () => string,
    authMiddleware: ReturnType<typeof authenticate>,
    repository: IBlogRepository,
    categoryWriteGuard: CategoryWriteGuard
) {
    const service = new BlogService(repository, categoryWriteGuard, generateId);
    const blogLookup: BlogVisibility = service;
    const blogCommentGuard: BlogCommentGuard = service;
    return { router: createBlogRouter(new BlogController(service), authMiddleware), blogLookup, blogCommentGuard };
}
