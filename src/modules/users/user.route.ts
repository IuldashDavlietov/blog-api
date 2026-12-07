import { Router } from "express";
import type { UserController } from "./user.controller.js";
import type { authenticate } from '../../middlewares/authentication.middleware.js';
import { authorize, requireUserAccess, requireAdmin } from "../../middlewares/authorization.middleware.js";
import { validateObjectId } from '../../middlewares/validation.middleware.js';
import { queryMiddleware } from "../../middlewares/query.middleware.js";
import { rateLimitByIp } from "../../middlewares/rate-limit.middleware.js";
import { userListQuerySchema } from "./user.validation.js";

export function createUserRouter(controller: UserController, authMiddleware: ReturnType<typeof authenticate>) {
    const router = Router();

    // Public routes
    router.post('/register', rateLimitByIp({ windowMs: 60 * 60_000, limit: 5 }), controller.register);
    router.post('/login', rateLimitByIp({ windowMs: 15 * 60_000, limit: 10 }), controller.login);

    // All subsequent routes require authentication
    router.use(authMiddleware);

    // Validate resource ID
    router.param('id', validateObjectId);

    // Read operations
    router.get('/', authorize('read:users'), requireAdmin, queryMiddleware(userListQuerySchema), controller.getAll);
    router.get('/:id', authorize('read:users'), requireUserAccess(true), controller.getById);

    // Account management
    router.patch('/:id', authorize('update:users'), requireUserAccess(true), controller.updateProfile);
    router.patch('/:id/password', authorize('update:users'), requireUserAccess(), controller.changePassword);

    // Administrative operations
    router.post('/', authorize('create:users'), requireAdmin, controller.createUser);
    router.patch('/:id/role', authorize('update:users'), requireAdmin, controller.changeRole);
    router.patch('/:id/activity', authorize('update:users'), requireAdmin, controller.changeActivity);

    return router;
}
