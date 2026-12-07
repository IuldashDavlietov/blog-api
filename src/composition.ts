import { Router } from "express";
import { Types } from "mongoose";
import { env } from "./shared/config/env.js";
import { Argon2PasswordHasher } from "./shared/security/password.js";
import { JwtTokenService } from "./shared/security/token.js";
import { createUserModule } from "./modules/users/user.composition.js";
import { createCategoryModule } from './modules/categories/category.composition.js';
import { createBlogModule } from './modules/blogs/blog.composition.js';
import { MongoBlogRepository } from './modules/blogs/blog.repository.js';
import { createCommentModule } from './modules/comments/comment.composition.js';
import { MongoCommentRepository } from './modules/comments/comment.repository.js';
import { healthRouter } from "./routes/health.route.js";

// Composes application modules and shared dependencies.
export function createApiRouter() {
    const router = Router();

    // Shared infrastructure
    const passwordHasher = new Argon2PasswordHasher();
    const tokenService = new JwtTokenService(env.JWT_SECRET);

    const generateId = (): string =>
        new Types.ObjectId().toHexString();

    // Compose Users module
    const users = createUserModule(
        passwordHasher,
        tokenService,
        generateId
    );
    const commentRepository = new MongoCommentRepository();
    const blogRepository = new MongoBlogRepository(commentRepository);
    const categories = createCategoryModule(generateId, users.authMiddleware, blogRepository);
    const blogs = createBlogModule(generateId, users.authMiddleware, blogRepository, categories.categoryWriteGuard);
    const comments = createCommentModule(generateId, users.authMiddleware, commentRepository, blogs.blogCommentGuard);

    // Mount application routes
    router.use(healthRouter);
    router.use('/users', users.router);
    router.use('/categories', categories.router);
    router.use('/blogs', blogs.router);
    router.use('/comments', comments.router);

    return router;
}
