import type { ClientSession } from 'mongoose';
import { ForbiddenError, NotFoundError } from '../../shared/error/app.errors.js';
import type { CategoryWriteGuard } from '../categories/category.repository.js';
import { Blog } from './blog.entity.js';
import type { BlogActor, BlogPatch } from './blog.entity.js';
import type { IBlogRepository } from './blog.repository.js';
import type { BlogListQuery, CreateBlogInput } from './blog.validation.js';

export interface BlogVisibility {
    existsVisible(id: string, actor: BlogActor): Promise<boolean>;
}

export interface BlogCommentGuard {
    withVisibleBlog<T>(id: string, actor: BlogActor, operation: (session: ClientSession) => Promise<T>): Promise<T>;
}

export class BlogService implements BlogVisibility, BlogCommentGuard {
    constructor(
        private readonly repository: IBlogRepository,
        private readonly categoryGuard: CategoryWriteGuard,
        private readonly generateId: () => string
    ) {}

    private scopeToActor(actor: BlogActor): string | undefined {
        return actor.role === 'Admin' ? undefined : actor.id;
    }

    private async requireWriteAccess(id: string, actor: BlogActor): Promise<void> {
        const blog = await this.repository.findVisibleById(id, this.scopeToActor(actor));
        if (!blog) {
            throw new NotFoundError('Blog not found');
        }
        if (actor.role !== 'Admin' && blog.userId !== actor.id) {
            throw new ForbiddenError('Forbidden');
        }
    }

    public existsVisible(id: string, actor: BlogActor): Promise<boolean> {
        return this.repository.existsVisible(id, this.scopeToActor(actor));
    }

    public withVisibleBlog<T>(id: string, actor: BlogActor, operation: (session: ClientSession) => Promise<T>): Promise<T> {
        return this.repository.withVisibleBlog(id, this.scopeToActor(actor), operation);
    }

    public async getById(id: string, actor: BlogActor) {
        const blog = await this.repository.findVisibleById(id, this.scopeToActor(actor));
        if (!blog) {
            throw new NotFoundError('Blog not found');
        }
        return blog;
    }

    public async getAll(query: BlogListQuery, actor: BlogActor) {
        const { items, total } = await this.repository.findAll(query, this.scopeToActor(actor));
        return {
            items,
            pagination: { page: query.page, limit: query.limit, total, totalPages: Math.ceil(total / query.limit) }
        };
    }

    public create(input: CreateBlogInput, actor: BlogActor) {
        const blog = new Blog({ ...input, id: this.generateId(), userId: actor.id, likes: 0, countOfVisitors: 0 });
        return this.categoryGuard.withCategoryWriteGuard(blog.getState().categoryId, session =>
            this.repository.create(blog, session));
    }

    public async update(id: string, patch: BlogPatch, actor: BlogActor) {
        await this.requireWriteAccess(id, actor);
        const changes = Blog.prepareChanges(patch);
        const ownerId = this.scopeToActor(actor);
        const categoryId = changes.categoryId;
        return categoryId === undefined
            ? this.repository.update(id, ownerId, changes)
            : this.categoryGuard.withCategoryWriteGuard(categoryId, session =>
                this.repository.update(id, ownerId, changes, session));
    }

    public async delete(id: string, actor: BlogActor): Promise<void> {
        await this.requireWriteAccess(id, actor);
        await this.repository.delete(id, this.scopeToActor(actor));
    }
}
