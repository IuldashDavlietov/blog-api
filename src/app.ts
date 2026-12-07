import express from 'express';
import type { Express } from 'express';
import helmet from 'helmet';
import cors from 'cors';

import { createApiRouter } from './composition.js';
import { documentsRouter } from './documents/documents.route.js';
import { notFoundHandler } from './middlewares/not-found.middleware.js';
import { errorHandler } from './middlewares/error.middleware.js';
import { env } from './shared/config/env.js';

export const app: Express = express();

// Security
app.use(helmet());
app.use(cors({
    origin: env.CORS_ORIGINS
}));

// Body parser
app.use(express.json({ limit: '100kb' }));

// Application routes
app.use(createApiRouter());
app.use('/documents', documentsRouter);

// Global handlers
app.use(notFoundHandler);
app.use(errorHandler);
