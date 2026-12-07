import { initializeAdministrator } from './modules/users/user.bootstrap.js';
import { ensureUserIndexes, MongoUserRepository } from './modules/users/user.repository.js';
import { registerUserSchema } from './modules/users/user.validation.js';
import { dbConnection, dbDisconnection } from './shared/db/dbConnection.js';
import { ConflictError } from './shared/error/app.errors.js';
import { logger } from './shared/logger/logger.js';
import { Argon2PasswordHasher } from './shared/security/password.js';

async function bootstrapAdmin(): Promise<void> {
    const input = registerUserSchema.safeParse({
        username: process.env.BOOTSTRAP_ADMIN_USERNAME,
        email: process.env.BOOTSTRAP_ADMIN_EMAIL,
        password: process.env.BOOTSTRAP_ADMIN_PASSWORD,
        firstName: process.env.BOOTSTRAP_ADMIN_FIRST_NAME,
        lastName: process.env.BOOTSTRAP_ADMIN_LAST_NAME
    });
    if (!input.success) {
        logger.error('Invalid BOOTSTRAP_ADMIN configuration');
        process.exitCode = 1;
        return;
    }

    try {
        await dbConnection();
        await ensureUserIndexes();
        const created = await initializeAdministrator(input.data, new MongoUserRepository(), new Argon2PasswordHasher());
        logger.info(created ? 'Administrator initialized' : 'Administrator initialization skipped');
    } finally {
        await dbDisconnection();
    }
}

try {
    await bootstrapAdmin();
} catch (error) {
    logger.error({ errorType: error instanceof Error ? error.name : 'UnknownError' }, error instanceof ConflictError
        ? 'Administrator initialization conflicts with an existing user'
        : 'Administrator initialization failed');
    process.exitCode = 1;
}
