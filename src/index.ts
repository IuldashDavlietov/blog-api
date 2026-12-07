import { app } from "./app.js";
import { env } from './shared/config/env.js';
import { logger } from './shared/logger/logger.js';
import { assertTransactionTopology, dbConnection, dbDisconnection } from "./shared/db/dbConnection.js";
import { ensureUserIndexes } from './modules/users/user.repository.js';
import { ensureCategoryIndexes } from './modules/categories/category.repository.js';
import { ensureBlogIndexes } from './modules/blogs/blog.repository.js';
import { ensureCommentIndexes } from './modules/comments/comment.repository.js';
import { listen } from './shared/http/listen.js';

async function bootstrap(): Promise<void> {
    let stage = 'database connection';
    try {
        await dbConnection();
        stage = 'MongoDB transaction topology (replica set or sharded cluster required)';
        await assertTransactionTopology();
        stage = 'Users index creation';
        await ensureUserIndexes();
        stage = 'Categories index creation';
        await ensureCategoryIndexes();
        stage = 'Blogs index creation';
        await ensureBlogIndexes();
        stage = 'Comments index creation';
        await ensureCommentIndexes();
        stage = 'HTTP listen';
        await listen(app, { port: env.PORT });
        logger.info({ port: env.PORT }, 'HTTP server listening');
    } catch (error) {
        logger.error({
            stage,
            errorType: error instanceof Error ? error.name : 'UnknownError',
            port: env.PORT
        }, 'Application startup failed');
        process.exitCode = 1;
        await dbDisconnection().catch(() => undefined);
    }
}

await bootstrap();
