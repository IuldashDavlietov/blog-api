import { app } from "./app.js";
import { env } from './shared/config/env.js';
import { logger } from './shared/logger/logger.js';
import { assertTransactionTopology, dbConnection, dbDisconnection } from "./shared/db/dbConnection.js";
import { ensureUserIndexes } from './modules/users/user.repository.js';
import { ensureCategoryIndexes } from './modules/categories/category.repository.js';
import { ensureBlogIndexes } from './modules/blogs/blog.repository.js';
import { ensureCommentIndexes } from './modules/comments/comment.repository.js';
import { listen } from './shared/http/listen.js';
import type { Server } from 'node:http';

const SHUTDOWN_TIMEOUT_MS = 25_000;

async function bootstrap(): Promise<void> {
    let server: Server | undefined;
    let watchdog: NodeJS.Timeout | undefined;
    const shutdown = Promise.withResolvers<void>();

    const requestShutdown = (signal: NodeJS.Signals): void => {
        if (watchdog) {
            return;
        }
        logger.info({ signal }, 'Application shutdown requested');
        watchdog = setTimeout(() => {
            logger.error('Application shutdown timed out');
            process.exit(1);
        }, SHUTDOWN_TIMEOUT_MS).unref();
        shutdown.resolve();
    };

    process.on('SIGTERM', requestShutdown);
    process.on('SIGINT', requestShutdown);

    let stage = 'database connection';
    try {
        await dbConnection();
        if (watchdog) {
            return;
        }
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
        if (watchdog) {
            return;
        }
        stage = 'HTTP listen';
        server = await listen(app, { host: '0.0.0.0', port: env.PORT });
        if (!watchdog) {
            logger.info({ port: env.PORT }, 'HTTP server listening');
        }
        await shutdown.promise;
    } catch (error) {
        logger.error({
            stage,
            errorType: error instanceof Error ? error.name : 'UnknownError',
            port: env.PORT
        }, 'Application startup failed');
        process.exitCode = 1;
    } finally {
        await server?.[Symbol.asyncDispose]().catch(() => {
            logger.error('HTTP server shutdown failed');
            process.exitCode = 1;
        });
        await dbDisconnection().catch(() => {
            logger.error('Database shutdown failed');
            process.exitCode = 1;
        });
        if (watchdog && !process.exitCode) {
            logger.info('Application shutdown complete');
        }
        clearTimeout(watchdog);
        process.off('SIGTERM', requestShutdown);
        process.off('SIGINT', requestShutdown);
    }
}

await bootstrap();
