import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import type { Server } from 'node:http';
import { after, before, test } from 'node:test';
import SwaggerParser from '@apidevtools/swagger-parser';
import type { Router } from 'express';
import type { openapi } from '../src/documents/openapi.js';
import { listen } from '../src/shared/http/listen.js';

let server: Server;
let baseUrl: string;
let apiRouter: Router;

before(async () => {
    process.env.NODE_ENV = 'test';
    process.env.MONGODB_URI = 'mongodb://127.0.0.1:1/unused';
    process.env.JWT_SECRET = randomBytes(32).toString('hex');
    const { app } = await import('../src/app.js');
    const { createApiRouter } = await import('../src/composition.js');
    apiRouter = createApiRouter();
    server = await listen(app, { port: 0, host: '127.0.0.1' });
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    baseUrl = 'http://127.0.0.1:' + address.port;
});

after(async () => {
    await server?.[Symbol.asyncDispose]();
});

async function fetchSpec(): Promise<typeof openapi> {
    const response = await fetch(baseUrl + '/documents/openapi.json');
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type') ?? '', /application\/json/);
    return response.json();
}

test('published OpenAPI is structurally valid with local references and a relative API server', async () => {
    const spec = await fetchSpec();
    assert.equal(spec.openapi, '3.0.3');
    assert.deepEqual(spec.servers, [{ url: '/' }]);
    await SwaggerParser.validate(spec as unknown as SwaggerParser['api'], { resolve: { external: false } });
});

test('OpenAPI matches the implemented functional methods and paths', async () => {
    const spec = await fetchSpec();
    const documented = Object.entries(spec.paths).flatMap(([path, operations]) =>
        Object.keys(operations).map(method => method + ' ' + path));
    const implemented = apiRouter.stack.flatMap(entry => {
        // Express 5 router layers expose their mount matchers through match().
        const layer = entry as unknown as { match(path: string): boolean; handle: Router };
        const prefix = layer.match('/__openapi_route_probe__') ? '/' :
            ['/users', '/categories', '/blogs', '/comments'].find(path => layer.match(path));
        assert.ok(prefix);
        return layer.handle.stack.flatMap(child => {
            const route = child.route;
            if (!route) return [];
            const path = (prefix === '/' ? '' : prefix) + (route.path === '/' ? '' : route.path);
            const methods = new Set(route.stack.map(handler => handler.method));
            return [...methods].map(method => method + ' ' + path.replace(/:(\w+)/g, '{$1}'));
        });
    });
    assert.equal(documented.length, 25);
    assert.deepEqual(documented.sort(), implemented.sort());
});

test('JWT security is inherited by protected routes and disabled only on the three public routes', async () => {
    const spec = await fetchSpec();
    assert.deepEqual(spec.components.securitySchemes.bearerAuth, { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' });
    const publicOps = ['get /health', 'post /users/register', 'post /users/login'];
    const ids = new Set<string>();
    for (const [path, methods] of Object.entries(spec.paths)) {
        for (const [method, operation] of Object.entries(methods)) {
            const effectiveSecurity = operation.security ?? spec.security;
            assert.deepEqual(effectiveSecurity, publicOps.includes(method + ' ' + path) ? [] : [{ bearerAuth: [] }]);
            assert.ok(!ids.has(operation.operationId));
            ids.add(operation.operationId);
        }
    }
});

test('response schemas exclude private fields and 204 responses have no body', async () => {
    const spec = await fetchSpec();
    const resolved = await SwaggerParser.dereference(spec as unknown as SwaggerParser['api'], { resolve: { external: false } });
    const paths = resolved.paths as typeof spec.paths;
    const responseSchemas = Object.values(paths).flatMap(methods =>
        Object.values(methods).flatMap(operation => Object.entries(operation.responses)));
    for (const [status, response] of responseSchemas) {
        assert.doesNotMatch(JSON.stringify(response), /passwordHash|referenceVersion|JWT_SECRET|BOOTSTRAP_ADMIN_PASSWORD/);
        if (status === '204') assert.equal(Object.hasOwn(response as object, 'content'), false);
    }
    assert.equal(responseSchemas.filter(([status]) => status === '204').length, 4);
});

test('Swagger UI, CSS, bundle and initializer are served with the default Helmet policy', async () => {
    const redirect = await fetch(baseUrl + '/documents/swagger', { redirect: 'manual' });
    assert.equal(redirect.status, 308);
    assert.equal(new URL(redirect.headers.get('location') ?? '', redirect.url).pathname, '/documents/swagger/');
    const page = await fetch(baseUrl + '/documents/swagger/');
    assert.equal(page.status, 200);
    assert.match(page.headers.get('content-security-policy') ?? '', /script-src 'self'/);
    const html = await page.text();
    assert.match(html, /id="swagger-ui"/);
    for (const [asset, contentType] of [['swagger-ui.css', /text\/css/], ['swagger-ui-bundle.js', /javascript/],
        ['initialize.js', /javascript/]] as const) {
        assert.ok(html.includes('./' + asset));
        const response = await fetch(new URL(asset, page.url));
        assert.equal(response.status, 200);
        assert.match(response.headers.get('content-type') ?? '', contentType);
        const body = await response.text();
        assert.ok(body.length > 100);
        if (asset === 'initialize.js') {
            assert.match(body, /url: '\.\.\/openapi\.json'/);
            assert.match(body, /persistAuthorization: false/);
            assert.match(body, /validatorUrl: null/);
        }
    }
    assert.equal((await fetch(baseUrl + '/documents/swagger/missing.js')).status, 404);
    assert.equal((await fetch(baseUrl + '/documents/missing')).status, 404);
});
