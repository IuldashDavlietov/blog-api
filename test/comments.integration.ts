import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import type { Server } from 'node:http';
import { after, before, beforeEach, test } from 'node:test';
import mongoose from 'mongoose';
import { createBlogModule } from '../src/modules/blogs/blog.composition.js';
import type { BlogActor } from '../src/modules/blogs/blog.entity.js';
import BlogModel from '../src/modules/blogs/blog.model.js';
import { ensureBlogIndexes, MongoBlogRepository } from '../src/modules/blogs/blog.repository.js';
import { ensureCategoryIndexes, MongoCategoryRepository } from '../src/modules/categories/category.repository.js';
import CommentModel from '../src/modules/comments/comment.model.js';
import { ensureCommentIndexes, MongoCommentRepository } from '../src/modules/comments/comment.repository.js';
import { CommentService } from '../src/modules/comments/comment.service.js';
import { authenticate } from '../src/middlewares/authentication.middleware.js';
import { User } from '../src/modules/users/user.entity.js';
import { ensureUserIndexes, MongoUserRepository } from '../src/modules/users/user.repository.js';
import { listen } from '../src/shared/http/listen.js';
import { JwtTokenService } from '../src/shared/security/token.js';

const baseUri = process.env.USERS_TEST_MONGO_URI ?? '';
assert.ok(/^mongodb:\/\/127\.0\.0\.1:\d+\/?$/.test(baseUri),
    'Set USERS_TEST_MONGO_URI to a disposable local MongoDB replica set');
const dbName = 'comments_test_' + randomUUID().replaceAll('-', '');
const databaseUri = baseUri.replace(/\/$/, '') + '/' + dbName;
const secret = randomBytes(32).toString('hex');
const tokens = new JwtTokenService(secret);
const id = () => new mongoose.Types.ObjectId().toHexString();
const users = new MongoUserRepository();
const blogs = new MongoBlogRepository(new MongoCommentRepository());
const categories = new MongoCategoryRepository(blogs);
const { blogCommentGuard } = createBlogModule(id, authenticate(tokens, users), blogs, categories);

let server: Server;
let baseUrl: string;
let categoryId: string;
const owner: BlogActor = { id: id(), role: 'User' };
const writer: BlogActor = { id: id(), role: 'User' };
const admin: BlogActor = { id: id(), role: 'Admin' };

before(async () => {
    process.env.NODE_ENV = 'test';
    process.env.MONGODB_URI = databaseUri;
    process.env.JWT_SECRET = secret;
    await mongoose.connect(databaseUri, { serverSelectionTimeoutMS: 3000 });
    await ensureUserIndexes();
    await ensureCategoryIndexes();
    await ensureBlogIndexes();
    await ensureCommentIndexes();
    for (const [index, actor] of [owner, writer, admin].entries()) {
        await users.create(new User({ ...actor, username: 'test-' + index, email: 'test-' + index + '@example.com',
            passwordHash: 'unused-fixture-hash', firstName: 'Test', lastName: 'User', isActive: true }));
    }

    const { app } = await import('../src/app.js');
    server = await listen(app, { host: '127.0.0.1', port: 0 });
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    baseUrl = 'http://127.0.0.1:' + address.port;
    const category = await request('/categories', 'POST', admin, { name: 'Comments fixture' });
    assert.equal(category.status, 201);
    categoryId = String(category.body.data.id);
});

beforeEach(async () => {
    await CommentModel.deleteMany({});
    await BlogModel.deleteMany({});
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

async function createBlog(isPublish = true) {
    const result = await request('/blogs', 'POST', owner, { categoryId, title: 'Editorial', content: 'Body', isPublish });
    assert.equal(result.status, 201);
    return result.body.data as { id: string; updatedAt: string };
}

async function createComment(blogId: string, actor: BlogActor = writer, comment = 'Example comment') {
    const result = await request('/comments', 'POST', actor, { blogId, comment });
    assert.equal(result.status, 201);
    assert.equal(result.body.success, true);
    return result.body.data as { id: string; blogId: string; userId: string; comment: string;
        createdAt: string; updatedAt: string };
}

async function publish(blogId: string, isPublish: boolean) {
    assert.equal((await request('/blogs/' + blogId, 'PATCH', owner, { isPublish })).status, 200);
}

test('Comment CRUD preserves immutable references, normalizes text and keeps parent timestamps private', async () => {
    const blog = await createBlog();
    const comment = await createComment(blog.id, writer, '  Cafe\u0301  ');
    assert.match(comment.id, /^[a-f0-9]{24}$/);
    assert.equal(comment.comment, 'Café');
    assert.equal(comment.userId, writer.id);
    assert.equal(comment.blogId, blog.id);
    assert.ok(Number.isFinite(Date.parse(comment.createdAt)));
    assert.equal(comment.createdAt, comment.updatedAt);

    const path = '/comments/' + comment.id;
    assert.deepEqual(await request(path, 'GET', owner), { status: 200, body: { success: true, data: comment } });
    const edited = await request(path, 'PATCH', writer, { comment: '  Edited  ' });
    assert.equal(edited.status, 200);
    assert.equal(edited.body.data.comment, 'Edited');
    assert.equal(edited.body.data.userId, writer.id);
    assert.equal(edited.body.data.blogId, blog.id);
    assert.equal(edited.body.data.createdAt, comment.createdAt);

    const parent = await request('/blogs/' + blog.id, 'GET', writer);
    assert.equal(parent.body.data.updatedAt, blog.updatedAt);
    assert.equal(Object.hasOwn(parent.body.data, 'referenceVersion'), false);
    assert.deepEqual(await request(path, 'DELETE', writer), { status: 204, body: '' });
    for (const method of ['GET', 'PATCH', 'DELETE']) {
        assert.equal((await request(path, method, writer, method === 'PATCH' ? { comment: 'Missing' } : undefined)).status, 404);
    }
});

test('authentication, comment ownership and administrator permissions apply to all routes', async () => {
    const blog = await createBlog();
    const existing = await createComment(blog.id);
    const path = '/comments/' + existing.id;
    for (const [url, method] of [['/comments', 'GET'], ['/comments', 'POST'], [path, 'GET'],
        [path, 'PATCH'], [path, 'DELETE']] as const) {
        assert.equal((await request(url, method)).status, 401);
    }
    assert.equal((await request(path, 'PATCH', owner, { comment: 'Blocked' })).status, 403);
    assert.equal((await request(path, 'DELETE', owner)).status, 403);

    await publish(blog.id, false);
    assert.equal((await request(path, 'PATCH', owner, { comment: 'Still blocked' })).status, 403);
    assert.equal((await request(path, 'PATCH', writer, { comment: 'Blog is hidden' })).status, 404);
    assert.equal((await request(path, 'DELETE', writer)).status, 404);
    assert.equal((await request(path, 'GET', admin)).status, 200);
    assert.equal((await createComment(blog.id, admin)).userId, admin.id);
    const moderated = await request(path, 'PATCH', admin, { comment: 'Admin edit' });
    assert.equal(moderated.status, 200);
    assert.equal(moderated.body.data.userId, writer.id);
    assert.equal((await request(path, 'DELETE', admin)).status, 204);
});

test('validation rejects invalid IDs, invalid payloads, and mass assignment on both write paths', async () => {
    const blog = await createBlog();
    const existing = await createComment(blog.id);
    const path = '/comments/' + existing.id;
    for (const invalid of [{}, { blogId: 'invalid', comment: 'Valid' }, { blogId: blog.id, comment: 123 },
        { blogId: blog.id, comment: '  ' }, { blogId: blog.id, comment: 'a'.repeat(2001) }]) {
        assert.equal((await request('/comments', 'POST', writer, invalid)).status, 400);
    }
    for (const fields of [{ id: id() }, { userId: admin.id }, { createdAt: '2025-01-01' },
        { updatedAt: '2025-01-01' }, { unexpected: true }]) {
        assert.equal((await request('/comments', 'POST', writer, { blogId: blog.id, comment: 'Valid', ...fields })).status, 400);
        assert.equal((await request(path, 'PATCH', writer, { comment: 'Valid', ...fields })).status, 400);
    }
    assert.equal((await request(path, 'PATCH', writer, { blogId: id(), comment: 'Move' })).status, 400);
    assert.equal((await request(path, 'PATCH', writer, {})).status, 400);
    for (const method of ['GET', 'PATCH', 'DELETE']) {
        assert.equal((await request('/comments/bad-id', method, writer)).status, 400);
    }
    for (const query of ['blogId=bad', 'page=0', 'limit=101', 'sortBy=userId', 'order=down', 'unknown=1']) {
        assert.equal((await request('/comments?' + query, 'GET', writer)).status, 400);
    }
    assert.deepEqual((await request(path, 'GET', writer)).body.data, existing);
});

test('hidden and missing blogs look alike when creating or filtering comments', async () => {
    const blog = await createBlog(false);
    const draftComment = await createComment(blog.id, owner);
    const hidden = await request('/comments', 'POST', writer, { blogId: blog.id, comment: 'Blocked' });
    const absent = await request('/comments', 'POST', writer, { blogId: id(), comment: 'Blocked' });
    assert.equal(hidden.status, 404);
    assert.deepEqual(hidden, absent);
    assert.equal((await request('/comments/' + draftComment.id, 'GET', writer)).status, 404);
    assert.deepEqual(await request('/comments?blogId=' + blog.id, 'GET', writer),
        await request('/comments?blogId=' + id(), 'GET', writer));
    assert.equal((await request('/comments/' + draftComment.id, 'GET', owner)).status, 200);
});

test('literal search, list counts and pagination respect publication changes and the blog filter', async () => {
    const visible = await createBlog();
    const hidden = await createBlog(false);
    const first = await createComment(visible.id, writer, 'First [hint]');
    const second = await createComment(visible.id, owner, 'Second [hint]');
    await createComment(hidden.id, owner, 'Hidden [hint]');
    await createComment(visible.id, owner, 'No brackets hint');
    const query = '/comments?search=%5BHINT%5D&order=desc&limit=1';
    const page = await request(query, 'GET', writer);
    assert.equal(page.status, 200);
    assert.deepEqual(page.body.pagination, { page: 1, limit: 1, total: 2, totalPages: 2 });
    assert.equal(page.body.data[0].id, second.id);
    assert.equal((await request(query + '&page=2', 'GET', writer)).body.data[0].id, first.id);
    assert.equal((await request(query, 'GET', admin)).body.pagination.total, 3);

    await publish(visible.id, false);
    assert.equal((await request('/comments/' + first.id, 'GET', writer)).status, 404);
    assert.deepEqual((await request(query, 'GET', writer)).body,
        { success: true, data: [], pagination: { page: 1, limit: 1, total: 0, totalPages: 0 } });
    assert.equal((await request(query, 'GET', owner)).body.pagination.total, 3);
    await publish(hidden.id, true);
    assert.equal((await request(query + '&blogId=' + hidden.id + '&sortBy=updatedAt', 'GET', writer)).body.pagination.total, 1);
    assert.equal((await request(query + '&blogId=' + visible.id, 'GET', writer)).body.pagination.total, 0);
});

test('blog deletion preserves ownership and conflicts while any comment exists', async () => {
    const blog = await createBlog();
    const comment = await createComment(blog.id);
    const path = '/blogs/' + blog.id;
    assert.equal((await request(path, 'DELETE', writer)).status, 403);
    await publish(blog.id, false);
    for (const actor of [owner, admin]) {
        const denied = await request(path, 'DELETE', actor);
        assert.deepEqual(denied, { status: 409, body: { success: false, message: 'Blog is referenced by a comment' } });
    }
    assert.equal((await request('/comments/' + comment.id, 'DELETE', admin)).status, 204);
    assert.equal((await request(path, 'DELETE', owner)).status, 204);
});

test('concurrent Comment creation and Blog deletion never leave a dangling reference', async () => {
    for (let attempt = 0; attempt < 4; attempt += 1) {
        const blog = await createBlog();
        const remove = () => request('/blogs/' + blog.id, 'DELETE', owner);
        const deletingFirst = attempt % 2 === 0 ? undefined : remove();
        const [created, deleted] = await Promise.all([
            request('/comments', 'POST', writer, { blogId: blog.id, comment: 'Concurrent' }),
            deletingFirst ?? remove()
        ]);
        const exists = (await BlogModel.exists({ _id: blog.id })) !== null;
        const refs = await CommentModel.countDocuments({ blogId: blog.id });
        assert.deepEqual([created.status, deleted.status, exists, refs],
            created.status === 201 ? [201, 409, true, 1] : [404, 204, false, 0]);
    }
});

test('concurrent unpublishing and Comment creation respect the serialized visibility decision', async () => {
    for (let attempt = 0; attempt < 4; attempt += 1) {
        const blog = await createBlog();
        const unpublishFirst = attempt % 2 === 0 ? undefined : publish(blog.id, false);
        const [created] = await Promise.all([
            request('/comments', 'POST', writer, { blogId: blog.id, comment: 'Concurrent' }),
            unpublishFirst ?? publish(blog.id, false)
        ]);
        assert.ok(created.status === 201 || created.status === 404);
        assert.equal(await CommentModel.countDocuments({ blogId: blog.id }), created.status === 201 ? 1 : 0);
        const visible = await request('/comments?blogId=' + blog.id, 'GET', writer);
        assert.equal(visible.body.pagination.total, 0);
    }
});

test('edit and deletion recheck Blog visibility under the transaction after a successful preliminary read', { timeout: 10_000 }, async () => {
    const blog = await createBlog();
    const existing = await createComment(blog.id);
    for (const operation of ['update', 'delete'] as const) {
        await publish(blog.id, true);
        const read = Promise.withResolvers<void>();
        const release = Promise.withResolvers<void>();
        class PausedCommentRepository extends MongoCommentRepository {
            override async findVisibleById(commentId: string, viewerId: string | undefined) {
                const found = await super.findVisibleById(commentId, viewerId);
                read.resolve();
                await release.promise;
                return found;
            }
        }
        const service = new CommentService(new PausedCommentRepository(), blogCommentGuard, id);
        const writing = operation === 'update'
            ? service.update(existing.id, 'Must not write', writer)
            : service.delete(existing.id, writer);
        try {
            await Promise.race([read.promise, writing]);
            await publish(blog.id, false);
        } finally {
            release.resolve();
        }
        await assert.rejects(writing, { message: 'Blog not found' });
        const stored = await CommentModel.findById(existing.id);
        assert.equal(stored?.comment, existing.comment);
    }
});
