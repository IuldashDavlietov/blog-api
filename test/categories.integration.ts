import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import type { Server } from 'node:http';
import { after, before, beforeEach, test } from 'node:test';
import { promisify } from 'node:util';
import mongoose from 'mongoose';
import { ensureBlogIndexes, MongoBlogRepository } from '../src/modules/blogs/blog.repository.js';
import { MongoCommentRepository } from '../src/modules/comments/comment.repository.js';
import { createCategoryModule } from '../src/modules/categories/category.composition.js';
import CategoryModel from '../src/modules/categories/category.model.js';
import { ensureCategoryIndexes } from '../src/modules/categories/category.repository.js';
import { User } from '../src/modules/users/user.entity.js';
import { ensureUserIndexes, MongoUserRepository } from '../src/modules/users/user.repository.js';
import { authenticate } from '../src/middlewares/authentication.middleware.js';
import { listen } from '../src/shared/http/listen.js';
import { JwtTokenService } from '../src/shared/security/token.js';

const baseUri = process.env.USERS_TEST_MONGO_URI ?? '';
assert.ok(/^mongodb:\/\/127\.0\.0\.1:\d+\/?$/.test(baseUri),
    'Set USERS_TEST_MONGO_URI to a disposable local MongoDB instance');
const dbName = 'categories_test_' + randomUUID().replaceAll('-', '');
const databaseUri = baseUri.replace(/\/$/, '') + '/' + dbName;
const secret = randomBytes(32).toString('hex');
const tokens = new JwtTokenService(secret);
const generateId = () => new mongoose.Types.ObjectId().toHexString();
const users = new MongoUserRepository();
const { categoryLookup } = createCategoryModule(
    generateId, authenticate(tokens, users), new MongoBlogRepository(new MongoCommentRepository())
);

let server: Server;
let baseUrl: string;
let adminToken: string;
let userToken: string;

before(async () => {
    process.env.NODE_ENV = 'test';
    process.env.MONGODB_URI = databaseUri;
    process.env.JWT_SECRET = secret;
    await mongoose.connect(databaseUri, { serverSelectionTimeoutMS: 3000 });
    await ensureUserIndexes();
    await ensureCategoryIndexes();
    await ensureBlogIndexes();
    for (const role of ['Admin', 'User'] as const) {
        const id = generateId();
        await users.create(new User({ id, role, username: role, email: role + '@example.com',
            passwordHash: 'unused-fixture-hash', firstName: 'Test', lastName: role, isActive: true }));
        if (role === 'Admin') {
            adminToken = tokens.sign(id);
        } else {
            userToken = tokens.sign(id);
        }
    }
    const { app } = await import('../src/app.js');
    server = await listen(app, { host: '127.0.0.1', port: 0 });
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    baseUrl = 'http://127.0.0.1:' + address.port + '/categories';
});

beforeEach(async () => {
    await CategoryModel.deleteMany({});
});

after(async () => {
    try {
        await server?.[Symbol.asyncDispose]();
        if (mongoose.connection.readyState === 1 && mongoose.connection.name === dbName) {
            await mongoose.connection.dropDatabase();
        }
    } finally {
        await mongoose.disconnect();
    }
});

async function request(path: string, method: string, token?: string, body?: unknown) {
    const headers = new Headers();
    if (token) {
        headers.set('Authorization', 'Bearer ' + token);
    }
    if (body !== undefined) {
        headers.set('Content-Type', 'application/json');
    }
    const response = await fetch(baseUrl + path, { method, headers, body: JSON.stringify(body) ?? null });
    assert.ok(response.status < 500);
    return { status: response.status, body: response.status === 204 ? await response.text() : await response.json() };
}

async function create(name: string) {
    const result = await request('', 'POST', adminToken, { name });
    assert.equal(result.status, 201);
    assert.equal(result.body.success, true);
    return result.body.data as { id: string; name: string; createdAt: string; updatedAt: string };
}

test('admin creates, renames and deletes a category and users can read it', async () => {
    const category = await create('  Cafe\u0301  ');
    assert.equal(category.name, 'Café');
    assert.match(category.id, /^[a-f0-9]{24}$/);
    assert.ok(Number.isFinite(Date.parse(category.createdAt)));
    assert.equal(category.createdAt, category.updatedAt);
    assert.equal(await categoryLookup.exists(category.id), true);
    const retrieved = await request('/' + category.id, 'GET', userToken);
    assert.deepEqual(retrieved, { status: 200, body: { success: true, data: category } });

    const renamed = await request('/' + category.id, 'PATCH', adminToken, { name: ' Espresso ' });
    assert.equal(renamed.status, 200);
    assert.equal(renamed.body.data.id, category.id);
    assert.equal(renamed.body.data.name, 'Espresso');
    assert.equal(renamed.body.data.createdAt, category.createdAt);
    assert.ok(Date.parse(renamed.body.data.updatedAt) > Date.parse(category.updatedAt));
    assert.deepEqual(await request('/' + category.id, 'DELETE', adminToken), { status: 204, body: '' });
    assert.equal(await categoryLookup.exists(category.id), false);
    assert.equal((await request('/' + category.id, 'GET', userToken)).status, 404);
});

test('authentication applies to all routes, and only administrators can write', async () => {
    const { id } = await create('Access control');
    for (const [path, method] of [['', 'GET'], ['/' + id, 'GET'], ['', 'POST'], ['/' + id, 'PATCH'], ['/' + id, 'DELETE']] as const) {
        assert.equal((await request(path, method)).status, 401);
        assert.equal((await request(path, method, 'invalid')).status, 401);
    }
    for (const [path, method] of [['', 'POST'], ['/' + id, 'PATCH'], ['/' + id, 'DELETE']] as const) {
        assert.equal((await request(path, method, userToken, { name: 'Forbidden' })).status, 403);
    }
    assert.equal((await request('/' + id, 'GET', adminToken)).status, 200);
});

test('invalid input and IDs return 400, while missing resources return 404', async () => {
    for (const body of [{}, { name: '  ' }, { name: 7 }, { name: 'a'.repeat(101) }, { name: 'Valid', extra: true }]) {
        assert.equal((await request('', 'POST', adminToken, body)).status, 400);
    }
    assert.equal((await request('/' + generateId(), 'PATCH', adminToken, {})).status, 400);
    for (const method of ['GET', 'PATCH', 'DELETE']) {
        const body = method === 'PATCH' ? { name: 'Missing' } : undefined;
        assert.equal((await request('/bad-id', method, adminToken, body)).status, 400);
        assert.equal((await request('/' + generateId(), method, adminToken, body)).status, 404);
    }
    for (const query of ['page=0', 'limit=101', 'sortBy=id', 'order=sideways', 'unknown=1', 'limit=1&limit=2']) {
        assert.equal((await request('?' + query, 'GET', userToken)).status, 400);
    }
});

test('unique indexes reject concurrent duplicate creates and conflicting updates', async () => {
    const indexes = await CategoryModel.listIndexes();
    assert.ok(indexes.some(index => index.unique && index.key.name === 1 && index.collation?.strength === 2));
    const results = await Promise.all(['  News ', 'news', 'NEWS'].map(name =>
        request('', 'POST', adminToken, { name })));
    assert.deepEqual(results.map(result => result.status).sort(), [201, 409, 409]);
    assert.equal(await CategoryModel.countDocuments(), 1);
    const { id } = await create('Other');
    const conflict = await request('/' + id, 'PATCH', adminToken, { name: ' news ' });
    assert.deepEqual(conflict, { status: 409, body: { success: false, message: 'Category name is already taken' } });
    const unchanged = await request('/' + id, 'GET', adminToken);
    assert.equal(unchanged.body.data.name, 'Other');
});

test('list supports literal search, sorting and pagination using Users envelopes', async () => {
    await create('Alpha [Guide]');
    await create('beta [guide]');
    await create('Gamma Guide');
    const first = await request('?search=%5BGUIDE%5D&sortBy=name&order=desc&limit=1', 'GET', userToken);
    assert.equal(first.status, 200);
    assert.equal(first.body.success, true);
    assert.deepEqual(first.body.pagination, { page: 1, limit: 1, total: 2, totalPages: 2 });
    assert.equal(first.body.data[0].name, 'beta [guide]');
    const second = await request('?search=%5BGUIDE%5D&sortBy=name&order=desc&limit=1&page=2', 'GET', userToken);
    assert.equal(second.body.data[0].name, 'Alpha [Guide]');
    const empty = await request('?search=%5B%5D', 'GET', adminToken);
    assert.deepEqual(empty.body, { success: true, data: [], pagination: { page: 1, limit: 20, total: 0, totalPages: 0 } });
});

test('startup refuses to listen when the Categories unique index cannot be created', async () => {
    await CategoryModel.collection.dropIndexes();
    await CategoryModel.collection.insertMany([{ name: 'Duplicate' }, { name: 'duplicate' }]);
    await assert.rejects(promisify(execFile)(process.execPath, ['--import', 'tsx', 'src/index.ts'], {
        env: { NODE_ENV: 'test', MONGODB_URI: databaseUri, JWT_SECRET: secret, PORT: '3000' },
        timeout: 10_000
    }), (error: unknown) => {
        assert.ok(error instanceof Error && 'stdout' in error && 'code' in error);
        assert.equal(error.code, 1);
        assert.match(String(error.stdout), /"stage":"Categories index creation"/);
        assert.doesNotMatch(String(error.stdout), /HTTP server listening/);
        return true;
    });
});
