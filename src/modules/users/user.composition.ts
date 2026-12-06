import { MongoUserRepository } from "./user.repository.js";
import { UserService } from "./user.service.js";
import { UserController } from "./user.controller.js";
import { createUserRouter } from "./user.route.js";
import type { PasswordHasher } from "../../shared/security/password.js";
import type { TokenService } from "../../shared/security/token.js";
import { authenticate } from "../../middlewares/authentication.middleware.js";

// Composes the Users module and its dependencies.
export function createUserModule(
    passwordHasher: PasswordHasher,
    tokenService: TokenService,
    generateId: () => string
) {
    const userRepository = new MongoUserRepository();
    const userService = new UserService(
        userRepository,
        passwordHasher,
        generateId,
        tokenService
    );

    const userController = new UserController(userService);
    const authMiddleware = authenticate(
        tokenService,
        userRepository
    );
    const router = createUserRouter(
        userController,
        authMiddleware
    );
    return {
        router,
        authMiddleware
    };
}
