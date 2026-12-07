import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import type { Server } from 'node:http';
import { after, before, test } from 'node:test';
import express from 'express';
import { rateLimitByIp } from '../src/middlewares/rate-limit.middleware.js';
import { changePasswordSchema, loginUserSchema } from '../src/modules/users/user.validation.js';
import { listen } from '../src/shared/http/listen.js';

const host = '127.0.0.1';
const trustedOrigin = 'https://blog.example';
const otherTrustedOrigin = 'http://localhost:5173';

let server: Server;
let baseUrl: string;

function portOf(server: Server): number {
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    return address.port;
}

before(async () => {
    process.env.NODE_ENV = 'test';
    process.env.MONGODB_URI = 'mongodb://127.0.0.1:1/unused';
    process.env.JWT_SECRET = randomBytes(32).toString('hex');
    process.env.CORS_ORIGINS = `${trustedOrigin}, ${otherTrustedOrigin}`;
    const { app } = await import('../src/app.js');
    server = await listen(app, { port: 0, host });
    baseUrl = `http://${host}:${portOf(server)}`;
});

after(async () => {
    await server?.[Symbol.asyncDispose]();
});

test('configured CORS origins get response headers and unknown origins do not', async () => {
    for (const origin of [trustedOrigin, otherTrustedOrigin, 'https://unknown.example']) {
        const response = await fetch(`${baseUrl}/health`, { headers: { Origin: origin } });
        assert.equal(response.status, 200);
        assert.equal(response.headers.get('access-control-allow-origin'),
            origin === trustedOrigin || origin === otherTrustedOrigin ? origin : null);
        await response.body?.cancel();
    }
});

test('JSON parser preserves 400, 413 and 415 responses', async () => {
    const cases = [
        { headers: {}, body: '{', status: 400, message: 'Invalid JSON body' },
        { headers: { 'Content-Encoding': 'gzip' }, body: '{}', status: 400, message: 'Invalid request' },
        { headers: {}, body: JSON.stringify('a'.repeat(101 * 1024)), status: 413, message: 'Request body too large' },
        { headers: { 'Content-Type': 'application/json; charset=latin1' }, body: '{}', status: 415,
            message: 'Unsupported request body charset or encoding' },
        { headers: { 'Content-Encoding': 'unsupported' }, body: '{}', status: 415,
            message: 'Unsupported request body charset or encoding' }
    ];
    for (const { headers, body, status, message } of cases) {
        const requestHeaders = new Headers({ 'Content-Type': 'application/json' });
        for (const [name, value] of Object.entries(headers)) {
            requestHeaders.set(name, value);
        }
        const response = await fetch(`${baseUrl}/users/login`, { method: 'POST', headers: requestHeaders, body });
        assert.equal(response.status, status);
        assert.deepEqual(await response.json(), { success: false, message });
    }
});

test('login and password change reject input beyond the existing password limit', () => {
    assert.equal(loginUserSchema.safeParse({ username: 'test-user', password: 'a'.repeat(128) }).success, true);
    assert.equal(loginUserSchema.safeParse({ username: 'test-user', password: 'a'.repeat(129) }).success, false);
    assert.equal(changePasswordSchema.shape.currentPassword.safeParse('a'.repeat(129)).success, false);
});

test('login and registration enforce separate limits before reaching Users services', async () => {
    for (const [route, limit] of [['login', 10], ['register', 5]] as const) {
        for (let attempt = 0; attempt <= limit; attempt += 1) {
            const response = await fetch(`${baseUrl}/users/${route}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': `192.0.2.${attempt + 1}` },
                body: '{}'
            });
            assert.equal(response.status, attempt < limit ? 400 : 429);
            if (attempt === limit) {
                assert.ok(Number(response.headers.get('retry-after')) > 0);
                assert.deepEqual(await response.json(), { success: false, message: 'Too many requests' });
            } else {
                await response.body?.cancel();
            }
        }
    }
});

test('rate limit budget resets after the window', async t => {
    let now = Date.now();
    t.mock.method(Date, 'now', () => now);
    const app = express();
    app.get('/', rateLimitByIp({ limit: 1, windowMs: 2000 }), (_req, res) => res.status(204).end());
    const localServer = await listen(app, { port: 0, host });
    try {
        const url = `http://${host}:${portOf(localServer)}`;
        assert.equal((await fetch(url)).status, 204);
        const blocked = await fetch(url);
        assert.equal(blocked.status, 429);
        assert.equal(blocked.headers.get('retry-after'), '2');
        await blocked.body?.cancel();
        now += 2000;
        assert.equal((await fetch(url)).status, 204);
    } finally {
        await localServer[Symbol.asyncDispose]();
    }
});

test('listen rejects on a port already occupied by the running app', async () => {
    await assert.rejects(listen(express(), { port: portOf(server), host }), { code: 'EADDRINUSE' });
});
