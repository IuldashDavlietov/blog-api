import { app } from "./app.js";
import { env } from './shared/config/env.js';
import { logger } from './shared/logger/logger.js';
import { dbConnection } from "./shared/db/dbConnection.js";

async function bootstrap(): Promise<void> {
    try {
        await dbConnection()
        app.listen(env.PORT, () => logger.info(`Running on: ${env.PORT}`))
    } catch (err: unknown) {
        logger.error(err, 'Error')
        process.exit(1)
    }
}

bootstrap();
