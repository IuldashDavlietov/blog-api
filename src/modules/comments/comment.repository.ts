import { Types } from 'mongoose';
import type { ClientSession, PipelineStage } from 'mongoose';
import { NotFoundError } from '../../shared/error/app.errors.js';
import { lookupVisibleBlog } from '../blogs/blog.repository.js';
import type { CommentBlogReferences } from '../blogs/blog.repository.js';
import type { Comment } from './comment.entity.js';
import CommentModel from './comment.model.js';
import type { CommentData } from './comment.model.js';
import type { CommentListQuery } from './comment.validation.js';

type CommentRow = CommentData & { _id: Types.ObjectId };
type CommentScope = { id: string; blogId: string; ownerId?: string };

export type CommentView = ReturnType<Comment['getState']> & { createdAt: Date; updatedAt: Date };

export interface ICommentRepository {
    findVisibleById(id: string, viewerId: string | undefined): Promise<CommentView | null>;
    findAll(query: CommentListQuery, viewerId: string | undefined): Promise<{ items: CommentView[]; total: number }>;
    create(comment: Comment, session: ClientSession): Promise<CommentView>;
    updateText(scope: CommentScope, comment: string, session: ClientSession): Promise<CommentView>;
    delete(scope: CommentScope, session: ClientSession): Promise<void>;
}

export async function ensureCommentIndexes(): Promise<void> {
    await CommentModel.createIndexes();
}

export class MongoCommentRepository implements ICommentRepository, CommentBlogReferences {
    private toView(row: CommentRow): CommentView {
        return {
            id: row._id.toString(),
            blogId: row.blogId.toString(),
            userId: row.userId.toString(),
            comment: row.comment,
            createdAt: row.createdAt,
            updatedAt: row.updatedAt
        };
    }

    private visibleBlogStages(viewerId: string | undefined): PipelineStage[] {
        return [lookupVisibleBlog(viewerId), { $match: { 'visibleBlog.0': { $exists: true } } }];
    }

    private writeFilter(scope: CommentScope) {
        return {
            _id: scope.id,
            blogId: scope.blogId,
            ...(scope.ownerId === undefined ? {} : { userId: scope.ownerId })
        };
    }

    public async findVisibleById(id: string, viewerId: string | undefined): Promise<CommentView | null> {
        const [row] = await CommentModel.aggregate<CommentRow>([
            { $match: { _id: new Types.ObjectId(id) } },
            ...this.visibleBlogStages(viewerId)
        ]).read('primary').readConcern('snapshot').exec();
        return row ? this.toView(row) : null;
    }

    public async findAll(query: CommentListQuery, viewerId: string | undefined) {
        const direction = query.order === 'asc' ? 1 : -1;
        const filter = {
            ...(query.blogId === undefined ? {} : { blogId: new Types.ObjectId(query.blogId) }),
            ...(query.search === undefined ? {} : {
                comment: new RegExp(query.search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i')
            })
        };
        const [page] = await CommentModel.aggregate<{ items: CommentRow[]; count: { total: number }[] }>([
            { $match: filter },
            { $sort: { [query.sortBy]: direction, _id: direction } },
            ...this.visibleBlogStages(viewerId),
            {
                $facet: {
                    items: [{ $skip: (query.page - 1) * query.limit }, { $limit: query.limit }],
                    count: [{ $count: 'total' }]
                }
            }
        ]).read('primary').readConcern('snapshot').allowDiskUse(true).exec();
        return { items: page?.items.map(row => this.toView(row)) ?? [], total: page?.count[0]?.total ?? 0 };
    }

    public async create(comment: Comment, session: ClientSession): Promise<CommentView> {
        const { id, ...state } = comment.getState();
        const document = await new CommentModel({ _id: id, ...state }).save({ session });
        return this.toView(document);
    }

    public async updateText(scope: CommentScope, comment: string, session: ClientSession): Promise<CommentView> {
        const document = await CommentModel.findOneAndUpdate(
            this.writeFilter(scope), { $set: { comment } },
            { returnDocument: 'after', runValidators: true, session }
        ).exec();
        if (!document) {
            throw new NotFoundError('Comment not found');
        }
        return this.toView(document);
    }

    public async delete(scope: CommentScope, session: ClientSession): Promise<void> {
        const result = await CommentModel.deleteOne(this.writeFilter(scope), { session }).exec();
        if (result.deletedCount === 0) {
            throw new NotFoundError('Comment not found');
        }
    }

    public async hasBlogReference(id: string, session: ClientSession): Promise<boolean> {
        return (await CommentModel.exists({ blogId: id }).session(session)) !== null;
    }
}
