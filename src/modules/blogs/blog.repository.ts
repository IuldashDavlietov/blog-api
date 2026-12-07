import type { ClientSession, QueryFilter } from 'mongoose';
import { NotFoundError } from '../../shared/error/app.errors.js';
import type { BlogCategoryReferences } from '../categories/category.repository.js';
import type { Blog, BlogChanges, BlogState } from './blog.entity.js';
import BlogModel from './blog.model.js';
import type { BlogData } from './blog.model.js';
import type { BlogListQuery } from './blog.validation.js';

type BlogDocument = InstanceType<typeof BlogModel>;

export type BlogView = BlogState & { createdAt: Date; updatedAt: Date };

export interface IBlogRepository {
    findVisibleById(id: string, viewerId: string | undefined): Promise<BlogView | null>;
    existsVisible(id: string, viewerId: string | undefined): Promise<boolean>;
    findAll(query: BlogListQuery, viewerId: string | undefined): Promise<{ items: BlogView[]; total: number }>;
    create(blog: Blog, session: ClientSession): Promise<BlogView>;
    update(id: string, ownerId: string | undefined, changes: BlogChanges, session?: ClientSession): Promise<BlogView>;
    delete(id: string, ownerId: string | undefined): Promise<boolean>;
}

export async function ensureBlogIndexes(): Promise<void> {
    await BlogModel.createIndexes();
}

export class MongoBlogRepository implements IBlogRepository, BlogCategoryReferences {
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

    private visibility(viewerId: string | undefined): QueryFilter<BlogData> {
        return viewerId === undefined ? {} : { $or: [{ isPublish: true }, { userId: viewerId }] };
    }

    private writeFilter(id: string, ownerId: string | undefined): QueryFilter<BlogData> {
        return ownerId === undefined ? { _id: id } : { _id: id, userId: ownerId };
    }

    public async findVisibleById(id: string, viewerId: string | undefined): Promise<BlogView | null> {
        const document = await BlogModel.findOne({ _id: id, ...this.visibility(viewerId) }).exec();
        return document ? this.toView(document) : null;
    }

    public async existsVisible(id: string, viewerId: string | undefined): Promise<boolean> {
        return (await BlogModel.exists({ _id: id, ...this.visibility(viewerId) })) !== null;
    }

    public async findAll(query: BlogListQuery, viewerId: string | undefined) {
        const filter: QueryFilter<BlogData> = this.visibility(viewerId);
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
        const document = await BlogModel.findOneAndUpdate(
            this.writeFilter(id, ownerId), update,
            { returnDocument: 'after', runValidators: true, ...(session ? { session } : {}) }
        ).exec();
        if (!document) {
            throw new NotFoundError('Blog not found');
        }
        return this.toView(document);
    }

    public async delete(id: string, ownerId: string | undefined): Promise<boolean> {
        const result = await BlogModel.deleteOne(this.writeFilter(id, ownerId)).exec();
        return result.deletedCount === 1;
    }

    public async hasCategoryReference(id: string, session: ClientSession): Promise<boolean> {
        return (await BlogModel.exists({ categoryId: id }).session(session)) !== null;
    }
}
