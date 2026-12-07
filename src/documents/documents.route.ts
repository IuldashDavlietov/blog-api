import { createRequire } from 'node:module';
import { basename, dirname } from 'node:path';
import { Router } from 'express';
import { openapi } from './openapi.js';

const require = createRequire(import.meta.url);
const assets = new Map([
    ['swagger-ui.css', require.resolve('swagger-ui-dist/swagger-ui.css')],
    ['swagger-ui-bundle.js', require.resolve('swagger-ui-dist/swagger-ui-bundle.js')]
]);

const page = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Blog API | Swagger UI</title>
  <link rel="stylesheet" href="./swagger-ui.css">
  <script defer src="./swagger-ui-bundle.js"></script>
  <script defer src="./initialize.js"></script>
</head>
<body><main id="swagger-ui"></main></body>
</html>`;

export const documentsRouter = Router({ strict: true });

documentsRouter.get('/openapi.json', (_req, res) => {
    res.json(openapi);
});
documentsRouter.get('/swagger', (_req, res) => {
    res.redirect(308, './swagger/');
});
documentsRouter.get('/swagger/', (_req, res) => {
    res.type('html').send(page);
});
documentsRouter.get('/swagger/initialize.js', (_req, res) => {
    res.type('application/javascript').send(`SwaggerUIBundle({
    url: '../openapi.json',
    dom_id: '#swagger-ui',
    persistAuthorization: false,
    validatorUrl: null
});`);
});
documentsRouter.get('/swagger/:asset', (req, res, next) => {
    const file = assets.get(req.params.asset);
    if (!file) {
        next();
        return;
    }
    res.sendFile(basename(file), { root: dirname(file) });
});
