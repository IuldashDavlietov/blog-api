import mongoose, { Types } from 'mongoose';
import type { ClientSession, PipelineStage, QueryFilter } from 'mongoose';
import { ConflictError, NotFoundError } from '../../shared/error/app.errors.js';
import type { BlogCategoryReferences } from '../categories/category.repository.js';
import type { Blog, BlogChanges, BlogState } from './blog.entity.js';
import BlogModel from './blog.model.js';
import type { BlogData } from './blog.model.js';
import type { BlogListQuery } from './blog.validation.js';

type BlogDocument = InstanceType<typeof BlogModel>;

export type BlogView = BlogState & { createdAt: Date; updatedAt: Date };

export interface CommentBlogReferences {
    hasBlogReference(id: string, session: ClientSession): Promise<boolean>;
}

function visibility(viewerId: string | undefined): QueryFilter<BlogData> {
    return viewerId === undefined ? {} : { $or: [{ isPublish: true }, { userId: new Types.ObjectId(viewerId) }] };
}

export function lookupVisibleBlog(viewerId: string | undefined): PipelineStage.Lookup {
    return {
        $lookup: {
            from: BlogModel.collection.name,
            localField: 'blogId',
            foreignField: '_id',
            pipeline: [{ $match: visibility(viewerId) }, { $project: { _id: 1 } }],
            as: 'visibleBlog'
        }
    };
}

export interface IBlogRepository {
    findVisibleById(id: string, viewerId: string | undefined): Promise<BlogView | null>;
    existsVisible(id: string, viewerId: string | undefined): Promise<boolean>;
    findAll(query: BlogListQuery, viewerId: string | undefined): Promise<{ items: BlogView[]; total: number }>;
    create(blog: Blog, session: ClientSession): Promise<BlogView>;
    update(id: string, ownerId: string | undefined, changes: BlogChanges, session?: ClientSession): Promise<BlogView>;
    withVisibleBlog<T>(id: string, viewerId: string | undefined, operation: (session: ClientSession) => Promise<T>): Promise<T>;
    delete(id: string, ownerId: string | undefined): Promise<void>;
}

export async function ensureBlogIndexes(): Promise<void> {
    await BlogModel.createIndexes();
}

export class MongoBlogRepository implements IBlogRepository, BlogCategoryReferences {
    constructor(private readonly commentReferences: CommentBlogReferences) {}

    private toView(document: BlogDocument): BlogView {
        return {
            id: document._id.toString(),
            userId: document.userId.toString(),
            categoryId: document.categoryId.toString(),
            title: document.title,
            content: document.content,
            ...(document.image == null ? {} : { image: document.image }),
            isPublish: document.isPublish,
            likes: document.likes,
            countOfVisitors: document.countOfVisitors,
            createdAt: document.createdAt,
            updatedAt: document.updatedAt
        };
    }

    private writeFilter(id: string, ownerId: string | undefined): QueryFilter<BlogData> {
        return ownerId === undefined ? { _id: id } : { _id: id, userId: ownerId };
    }

    public async findVisibleById(id: string, viewerId: string | undefined): Promise<BlogView | null> {
        const document = await BlogModel.findOne({ _id: id, ...visibility(viewerId) }).exec();
        return document ? this.toView(document) : null;
    }

    public async existsVisible(id: string, viewerId: string | undefined): Promise<boolean> {
        return (await BlogModel.exists({ _id: id, ...visibility(viewerId) })) !== null;
    }

    public async findAll(query: BlogListQuery, viewerId: string | undefined) {
        const filter: QueryFilter<BlogData> = visibility(viewerId);
        if (query.categoryId !== undefined) {
            filter.categoryId = query.categoryId;
        }
        if (query.isPublish !== undefined) {
            filter.isPublish = query.isPublish;
        }
        if (query.search !== undefined) {
            const pattern = new RegExp(query.search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
            filter.$and = [{ $or: [{ title: pattern }, { content: pattern }] }];
        }

        const direction = query.order === 'asc' ? 1 : -1;
        const [documents, total] = await Promise.all([
            BlogModel.find(filter)
                .sort({ [query.sortBy]: direction, _id: direction })
                .skip((query.page - 1) * query.limit)
                .limit(query.limit)
                .exec(),
            BlogModel.countDocuments(filter).exec()
        ]);
        return { items: documents.map(document => this.toView(document)), total };
    }

    public async create(blog: Blog, session: ClientSession): Promise<BlogView> {
        const { id, ...state } = blog.getState();
        const document = await new BlogModel({ _id: id, ...state }).save({ session });
        return this.toView(document);
    }

    public async update(id: string, ownerId: string | undefined, changes: BlogChanges, session?: ClientSession): Promise<BlogView> {
        const { image, ...fields } = changes;
        const update = {
            $set: { ...fields, ...(typeof image === 'string' ? { image } : {}) },
            ...(image === null ? { $unset: { image: 1 } } : {})
        };
        // Comment reads use majority-committed snapshots, so acknowledge publication there too.
        const document = await BlogModel.findOneAndUpdate(
            this.writeFilter(id, ownerId), update,
            {
                returnDocument: 'after',
                runValidators: true,
                ...(session ? { session } : {}),
                ...(!session && changes.isPublish !== undefined ? { writeConcern: { w: 'majority' as const } } : {})
            }
        ).exec();
        if (!document) {
            throw new NotFoundError('Blog not found');
        }
        return this.toView(document);
    }

    private withBlogWriteGuard<T>(filter: QueryFilter<BlogData>, operation: (session: ClientSession) => Promise<T>): Promise<T> {
        return mongoose.connection.transaction(async session => {
            // Write the same document that deletion and publication updates modify.
            const result = await BlogModel.updateOne(
                filter, { $inc: { referenceVersion: 1 } }, { session, timestamps: false }
            ).exec();
            if (result.matchedCount === 0) {
                throw new NotFoundError('Blog not found');
            }
            return operation(session);
        }, { readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' }, readPreference: 'primary' });
    }

    public withVisibleBlog<T>(id: string, viewerId: string | undefined, operation: (session: ClientSession) => Promise<T>): Promise<T> {
        return this.withBlogWriteGuard({ _id: id, ...visibility(viewerId) }, operation);
    }

    public async delete(id: string, ownerId: string | undefined): Promise<void> {
        const filter = this.writeFilter(id, ownerId);
        await this.withBlogWriteGuard(filter, async session => {
            if (await this.commentReferences.hasBlogReference(id, session)) {
                throw new ConflictError('Blog is referenced by a comment');
            }
            await BlogModel.deleteOne(filter, { session }).exec();
        });
    }

    public async hasCategoryReference(id: string, session: ClientSession): Promise<boolean> {
        return (await BlogModel.exists({ categoryId: id }).session(session)) !== null;
    }
}
