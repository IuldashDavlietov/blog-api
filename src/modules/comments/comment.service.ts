import { ForbiddenError, NotFoundError } from '../../shared/error/app.errors.js';
import type { BlogActor } from '../blogs/blog.entity.js';
import type { BlogCommentGuard } from '../blogs/blog.service.js';
import { Comment } from './comment.entity.js';
import type { ICommentRepository } from './comment.repository.js';
import type { CommentListQuery, CreateCommentInput } from './comment.validation.js';

export class CommentService {
    constructor(
        private readonly repository: ICommentRepository,
        private readonly blogGuard: BlogCommentGuard,
        private readonly generateId: () => string
    ) {}

    private scopeToActor(actor: BlogActor): string | undefined {
        return actor.role === 'Admin' ? undefined : actor.id;
    }

    private async writeScope(id: string, actor: BlogActor) {
        const comment = await this.getById(id, actor);
        const ownerId = this.scopeToActor(actor);
        if (ownerId !== undefined && ownerId !== comment.userId) {
            throw new ForbiddenError('Forbidden');
        }
        return { id, blogId: comment.blogId, ...(ownerId === undefined ? {} : { ownerId }) };
    }

    public async getById(id: string, actor: BlogActor) {
        const comment = await this.repository.findVisibleById(id, this.scopeToActor(actor));
        if (!comment) {
            throw new NotFoundError('Comment not found');
        }
        return comment;
    }

    public async getAll(query: CommentListQuery, actor: BlogActor) {
        const { items, total } = await this.repository.findAll(query, this.scopeToActor(actor));
        return {
            items,
            pagination: { page: query.page, limit: query.limit, total, totalPages: Math.ceil(total / query.limit) }
        };
    }

    public create(input: CreateCommentInput, actor: BlogActor) {
        const comment = new Comment(this.generateId(), actor.id, input.blogId, input.comment);
        return this.blogGuard.withVisibleBlog(comment.blogId, actor, session => this.repository.create(comment, session));
    }

    public async update(id: string, text: string, actor: BlogActor) {
        const comment = Comment.prepareText(text);
        const scope = await this.writeScope(id, actor);
        return this.blogGuard.withVisibleBlog(scope.blogId, actor, session =>
            this.repository.updateText(scope, comment, session));
    }

    public async delete(id: string, actor: BlogActor): Promise<void> {
        const scope = await this.writeScope(id, actor);
        await this.blogGuard.withVisibleBlog(scope.blogId, actor, session => this.repository.delete(scope, session));
    }
}
