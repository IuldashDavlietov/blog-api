import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import type { Server } from 'node:http';
import { after, before, beforeEach, test } from 'node:test';
import mongoose from 'mongoose';
import { createBlogModule } from '../src/modules/blogs/blog.composition.js';
import type { BlogActor } from '../src/modules/blogs/blog.entity.js';
import BlogModel from '../src/modules/blogs/blog.model.js';
import { ensureBlogIndexes, MongoBlogRepository } from '../src/modules/blogs/blog.repository.js';
import { ensureCommentIndexes, MongoCommentRepository } from '../src/modules/comments/comment.repository.js';
import CategoryModel from '../src/modules/categories/category.model.js';
import { ensureCategoryIndexes, MongoCategoryRepository } from '../src/modules/categories/category.repository.js';
import { authenticate } from '../src/middlewares/authentication.middleware.js';
import { User } from '../src/modules/users/user.entity.js';
import { ensureUserIndexes, MongoUserRepository } from '../src/modules/users/user.repository.js';
import { listen } from '../src/shared/http/listen.js';
import { JwtTokenService } from '../src/shared/security/token.js';

const baseUri = process.env.USERS_TEST_MONGO_URI ?? '';
assert.ok(/^mongodb:\/\/127\.0\.0\.1:\d+\/?$/.test(baseUri),
    'Set USERS_TEST_MONGO_URI to a disposable local MongoDB replica set');
const dbName = 'blogs_test_' + randomUUID().replaceAll('-', '');
const databaseUri = baseUri.replace(/\/$/, '') + '/' + dbName;
const secret = randomBytes(32).toString('hex');
const tokens = new JwtTokenService(secret);
const id = () => new mongoose.Types.ObjectId().toHexString();
const users = new MongoUserRepository();
const blogs = new MongoBlogRepository(new MongoCommentRepository());
const categories = new MongoCategoryRepository(blogs);
const { blogLookup } = createBlogModule(id, authenticate(tokens, users), blogs, categories);

let server: Server;
let baseUrl: string;
const owner = { id: id(), role: 'User' } as const;
const other = { id: id(), role: 'User' } as const;
const admin = { id: id(), role: 'Admin' } as const;

before(async () => {
    process.env.NODE_ENV = 'test';
    process.env.MONGODB_URI = databaseUri;
    process.env.JWT_SECRET = secret;
    const { assertTransactionTopology } = await import('../src/shared/db/dbConnection.js');
    await mongoose.connect(databaseUri, { serverSelectionTimeoutMS: 3000 });
    await assertTransactionTopology();
    await ensureUserIndexes();
    await ensureCategoryIndexes();
    await ensureBlogIndexes();
    await ensureCommentIndexes();
    for (const [index, actor] of [owner, other, admin].entries()) {
        await users.create(new User({ ...actor, username: 'test-' + index, email: 'test-' + index + '@example.com',
            passwordHash: 'unused-fixture-hash', firstName: 'Test', lastName: 'User', isActive: true }));
    }
    const { app } = await import('../src/app.js');
    server = await listen(app, { host: '127.0.0.1', port: 0 });
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    baseUrl = 'http://127.0.0.1:' + address.port;
});

beforeEach(async () => {
    await BlogModel.deleteMany({});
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

async function request(path: string, method: string, actor?: BlogActor, body?: unknown) {
    const headers = new Headers();
    if (actor) {
        headers.set('Authorization', 'Bearer ' + tokens.sign(actor.id));
    }
    if (body !== undefined) {
        headers.set('Content-Type', 'application/json');
    }
    const response = await fetch(baseUrl + path, { method, headers, body: JSON.stringify(body) ?? null });
    assert.ok(response.status < 500);
    return { status: response.status, body: response.status === 204 ? await response.text() : await response.json() };
}

async function createCategory(name: string) {
    const result = await request('/categories', 'POST', admin, { name });
    assert.equal(result.status, 201);
    return result.body.data as { id: string; updatedAt: string };
}

function blogInput(categoryId: string, extra: Record<string, unknown> = {}) {
    return { title: 'Editorial', content: 'Example content', categoryId, ...extra };
}

async function createBlog(categoryId: string, actor: BlogActor = owner, extra: Record<string, unknown> = {}) {
    const result = await request('/blogs', 'POST', actor, blogInput(categoryId, extra));
    assert.equal(result.status, 201);
    assert.equal(result.body.success, true);
    return result.body.data as { id: string; title: string; content: string; userId: string; categoryId: string;
        image?: string; isPublish: boolean; likes: number; countOfVisitors: number; createdAt: string; updatedAt: string };
}

test('blog CRUD derives the author and initializes the ERD fields', async () => {
    const category = await createCategory('Engineering');
    const blog = await createBlog(category.id, owner, {
        title: ' Editorial ', image: 'https://example.com/image.jpg'
    });
    assert.match(blog.id, /^[a-f0-9]{24}$/);
    assert.equal(blog.title, 'Editorial');
    assert.equal(blog.userId, owner.id);
    assert.equal(blog.categoryId, category.id);
    assert.equal(blog.isPublish, false);
    assert.equal(blog.likes, 0);
    assert.equal(blog.countOfVisitors, 0);
    assert.equal(blog.image, 'https://example.com/image.jpg');
    assert.ok(Number.isFinite(Date.parse(blog.createdAt)));
    assert.equal(blog.createdAt, blog.updatedAt);
    const categoryAfterCreate = await request('/categories/' + category.id, 'GET', admin);
    assert.equal(categoryAfterCreate.body.data.updatedAt, category.updatedAt);
    assert.equal(Object.hasOwn(categoryAfterCreate.body.data, 'referenceVersion'), false);
    assert.deepEqual(await request('/blogs/' + blog.id, 'GET', owner), {
        status: 200, body: { success: true, data: blog }
    });
    const update = await request('/blogs/' + blog.id, 'PATCH', owner, { isPublish: true, image: null, title: ' Revised ' });
    assert.equal(update.status, 200);
    assert.equal(update.body.data.title, 'Revised');
    assert.equal(update.body.data.isPublish, true);
    assert.equal(update.body.data.content, blog.content);
    assert.equal(update.body.data.createdAt, blog.createdAt);
    assert.equal(Object.hasOwn(update.body.data, 'image'), false);
    assert.deepEqual(await request('/blogs/' + blog.id, 'DELETE', owner), { status: 204, body: '' });
    for (const method of ['GET', 'PATCH', 'DELETE']) {
        assert.equal((await request('/blogs/' + blog.id, method, owner, method === 'PATCH' ? { title: 'Gone' } : undefined)).status, 404);
    }
});

test('authorization enforces login, owner-only writes, administrator access and a narrow visibility lookup', async () => {
    const { id: categoryId } = await createCategory('Authorization');
    const draft = await createBlog(categoryId);
    for (const [path, method] of [['/blogs', 'GET'], ['/blogs', 'POST'], ...['GET', 'PATCH', 'DELETE'].map(method =>
        ['/blogs/' + draft.id, method] as const)] as const) {
        assert.equal((await request(path, method)).status, 401);
    }
    assert.equal((await request('/blogs/' + draft.id, 'GET', other)).status, 404);
    assert.equal((await request('/blogs/' + draft.id, 'GET', admin)).status, 200);
    assert.equal((await request('/blogs/' + draft.id, 'PATCH', other, { title: 'Blocked' })).status, 404);
    assert.equal(await blogLookup.existsVisible(draft.id, owner), true);
    assert.equal(await blogLookup.existsVisible(draft.id, admin), true);
    assert.equal(await blogLookup.existsVisible(draft.id, other), false);

    const publication = await request('/blogs/' + draft.id, 'PATCH', admin, { isPublish: true });
    assert.equal(publication.body.data.userId, owner.id);
    assert.equal(await blogLookup.existsVisible(draft.id, other), true);
    assert.equal((await request('/blogs/' + draft.id, 'GET', other)).status, 200);
    assert.equal((await request('/blogs/' + draft.id, 'PATCH', other, { title: 'Blocked' })).status, 403);
    assert.equal((await request('/blogs/' + draft.id, 'DELETE', other)).status, 403);
    assert.equal((await request('/blogs/' + draft.id, 'DELETE', admin)).status, 204);
    assert.equal(await blogLookup.existsVisible(draft.id, admin), false);
    assert.equal((await createBlog(categoryId, admin)).userId, admin.id);
});

test('list applies visibility, literal search and category/publication filters before pagination and counts', async () => {
    const a = await createCategory('First');
    const b = await createCategory('Second');
    await createBlog(a.id, owner, { title: 'Alpha [Guide]' });
    await createBlog(a.id, other, { title: 'Beta Hidden', content: 'Other [guide]' });
    await createBlog(a.id, other, { title: 'Gamma Public', content: 'Other [guide]', isPublish: true });
    await createBlog(b.id, other, { title: 'Elsewhere [Guide]', isPublish: true });
    const query = '/blogs?categoryId=' + a.id + '&search=%5BGUIDE%5D&sortBy=title&order=desc&limit=1';
    const page = await request(query, 'GET', owner);
    assert.equal(page.status, 200);
    assert.deepEqual(page.body.pagination, { page: 1, limit: 1, total: 2, totalPages: 2 });
    assert.equal(page.body.data[0].title, 'Gamma Public');
    const second = await request(query + '&page=2', 'GET', owner);
    assert.equal(second.body.data[0].title, 'Alpha [Guide]');
    const drafts = await request(query + '&isPublish=false', 'GET', owner);
    assert.equal(drafts.body.pagination.total, 1);
    assert.equal(drafts.body.data[0].title, 'Alpha [Guide]');
    const adminDrafts = await request(query + '&isPublish=false', 'GET', admin);
    assert.equal(adminDrafts.body.pagination.total, 2);
    assert.equal(adminDrafts.body.data[0].title, 'Beta Hidden');
    assert.equal((await request(query + '&isPublish=true', 'GET', owner)).body.pagination.total, 1);
});

test('strict validation rejects invalid IDs, fields and attempts to write author or counters', async () => {
    const { id: categoryId } = await createCategory('Validation');
    const blog = await createBlog(categoryId);
    for (const data of [
        {}, blogInput('bad'),
        blogInput(categoryId, { title: '  ' }), blogInput(categoryId, { title: 'A'.repeat(201) }),
        blogInput(categoryId, { content: 'A'.repeat(10_001) }), blogInput(categoryId, { isPublish: 'true' }),
        blogInput(categoryId, { image: 'file:///image.png' }),
        blogInput(categoryId, { image: 'https://username@example.com/image.png' }),
        blogInput(categoryId, { image: 'https://example.com/' + 'a'.repeat(2048) })
    ]) {
        assert.equal((await request('/blogs', 'POST', owner, data)).status, 400);
    }
    for (const patch of [{ userId: other.id }, { likes: 7 }, { countOfVisitors: 5 }, { createdAt: '2025-01-01' }, { id: id() }]) {
        assert.equal((await request('/blogs', 'POST', owner, blogInput(categoryId, patch))).status, 400);
        assert.equal((await request('/blogs/' + blog.id, 'PATCH', owner, patch)).status, 400);
    }
    assert.equal((await request('/blogs/' + blog.id, 'PATCH', owner, {})).status, 400);
    for (const method of ['GET', 'PATCH', 'DELETE']) {
        assert.equal((await request('/blogs/bad-id', method, owner)).status, 400);
    }
    for (const query of ['categoryId=bad', 'isPublish=yes', 'page=0', 'limit=101', 'sortBy=likes', 'order=down', 'unknown=1']) {
        assert.equal((await request('/blogs?' + query, 'GET', owner)).status, 400);
    }
    const unchanged = (await request('/blogs/' + blog.id, 'GET', owner)).body.data;
    assert.equal(unchanged.userId, owner.id);
    assert.equal(unchanged.likes, 0);
    assert.equal(unchanged.countOfVisitors, 0);
});

test('category guards reject missing references and protect referenced categories through reassignment', async () => {
    const a = await createCategory('Source');
    const b = await createCategory('Destination');
    assert.equal((await request('/blogs', 'POST', owner, blogInput(id()))).status, 404);
    const blog = await createBlog(a.id);
    const failed = await request('/blogs/' + blog.id, 'PATCH', owner, { categoryId: id(), title: 'Must not write' });
    assert.equal(failed.status, 404);
    assert.equal((await request('/blogs/' + blog.id, 'GET', owner)).body.data.title, blog.title);
    const blocked = await request('/categories/' + a.id, 'DELETE', admin);
    assert.deepEqual(blocked, { status: 409, body: { success: false, message: 'Category is referenced by a blog' } });
    const changed = await request('/blogs/' + blog.id, 'PATCH', owner, { categoryId: b.id });
    assert.equal(changed.status, 200);
    assert.equal(changed.body.data.categoryId, b.id);
    assert.equal((await request('/categories/' + a.id, 'DELETE', admin)).status, 204);
    assert.equal((await request('/categories/' + b.id, 'DELETE', admin)).status, 409);
    assert.equal((await request('/blogs/' + blog.id, 'DELETE', owner)).status, 204);
    assert.equal((await request('/categories/' + b.id, 'DELETE', admin)).status, 204);
});

test('concurrent blog creation and category deletion never both commit', async () => {
    for (let attempt = 0; attempt < 4; attempt += 1) {
        const { id: categoryId } = await createCategory('Creation race ' + attempt);
        const create = () => request('/blogs', 'POST', owner, blogInput(categoryId));
        const remove = () => request('/categories/' + categoryId, 'DELETE', admin);
        const deletingFirst = attempt % 2 === 0 ? undefined : remove();
        const [created, deleted] = await Promise.all([create(), deletingFirst ?? remove()]);
        const exists = (await CategoryModel.exists({ _id: categoryId })) !== null;
        const refs = await BlogModel.countDocuments({ categoryId });
        assert.deepEqual([created.status, deleted.status, exists, refs],
            created.status === 201 ? [201, 409, true, 1] : [404, 204, false, 0]);
    }
});

test('concurrent category reassignment and destination deletion never leave a dangling reference', async () => {
    const source = await createCategory('Race source');
    for (let attempt = 0; attempt < 4; attempt += 1) {
        const target = await createCategory('Reassignment race ' + attempt);
        const blog = await createBlog(source.id);
        const [moved, deleted] = await Promise.all([
            request('/blogs/' + blog.id, 'PATCH', owner, { categoryId: target.id }),
            request('/categories/' + target.id, 'DELETE', admin)
        ]);
        const exists = (await CategoryModel.exists({ _id: target.id })) !== null;
        const stored = await BlogModel.findById(blog.id);
        assert.ok(stored);
        assert.deepEqual([moved.status, deleted.status, exists, stored.categoryId.toString()],
            moved.status === 200 ? [200, 409, true, target.id] : [404, 204, false, source.id]);
    }
});

test('concurrent updates to different fields preserve all submitted changes', async () => {
    const original = await createCategory('Original');
    const replacement = await createCategory('Replacement');
    const blog = await createBlog(original.id, owner, { isPublish: true });
    const writes = await Promise.all([
        request('/blogs/' + blog.id, 'PATCH', owner, { title: 'New title' }),
        request('/blogs/' + blog.id, 'PATCH', owner, { content: 'New content' }),
        request('/blogs/' + blog.id, 'PATCH', owner, { categoryId: replacement.id })
    ]);
    assert.deepEqual(writes.map(result => result.status), [200, 200, 200]);
    const stored = (await request('/blogs/' + blog.id, 'GET', owner)).body.data;
    assert.deepEqual([stored.title, stored.content, stored.categoryId], ['New title', 'New content', replacement.id]);
    assert.equal(stored.isPublish, true);
});
