import mongoose, { mongo } from 'mongoose';
import type { ClientSession } from 'mongoose';
import { ConflictError, NotFoundError } from '../../shared/error/app.errors.js';
import { Category } from './category.entity.js';
import CategoryModel, { categoryNameCollation } from './category.model.js';
import type { CategoryListQuery } from './category.validation.js';

type CategoryDocument = InstanceType<typeof CategoryModel>;

export type CategoryView = ReturnType<Category['getState']> & {
    createdAt: Date;
    updatedAt: Date;
};

export interface CategoryExistence {
    exists(id: string): Promise<boolean>;
}

export interface CategoryWriteGuard {
    withCategoryWriteGuard<T>(id: string, operation: (session: ClientSession) => Promise<T>): Promise<T>;
}

export interface BlogCategoryReferences {
    hasCategoryReference(id: string, session: ClientSession): Promise<boolean>;
}

export interface ICategoryRepository extends CategoryExistence {
    findById(id: string): Promise<CategoryView | null>;
    findAll(query: CategoryListQuery): Promise<{ items: CategoryView[]; total: number }>;
    create(category: Category): Promise<CategoryView>;
    updateName(category: Category): Promise<CategoryView>;
    delete(id: string): Promise<void>;
}

export async function ensureCategoryIndexes(): Promise<void> {
    await CategoryModel.createIndexes();
}

export class MongoCategoryRepository implements ICategoryRepository, CategoryWriteGuard {
    constructor(private readonly blogReferences: BlogCategoryReferences) {}

    private toView(document: CategoryDocument): CategoryView {
        const category = new Category(document._id.toString(), document.name);
        return { ...category.getState(), createdAt: document.createdAt, updatedAt: document.updatedAt };
    }

    private mapWriteError(error: unknown): unknown {
        if (error instanceof mongo.MongoServerError && error.code === 11000) {
            const keyPattern: unknown = error.keyPattern;
            if (typeof keyPattern === 'object' && keyPattern !== null && Object.hasOwn(keyPattern, 'name')) {
                return new ConflictError('Category name is already taken');
            }
        }
        return error;
    }

    public async exists(id: string): Promise<boolean> {
        return (await CategoryModel.exists({ _id: id })) !== null;
    }

    public async findById(id: string): Promise<CategoryView | null> {
        const document = await CategoryModel.findById(id).exec();
        return document ? this.toView(document) : null;
    }

    public async findAll(query: CategoryListQuery): Promise<{ items: CategoryView[]; total: number }> {
        const filter = query.search === undefined
            ? {}
            : { name: new RegExp(query.search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') };
        const direction = query.order === 'asc' ? 1 : -1;
        const [documents, total] = await Promise.all([
            CategoryModel.find(filter)
                .collation(categoryNameCollation)
                .sort({ [query.sortBy]: direction, _id: direction })
                .skip((query.page - 1) * query.limit)
                .limit(query.limit)
                .exec(),
            CategoryModel.countDocuments(filter).exec()
        ]);
        return { items: documents.map(document => this.toView(document)), total };
    }

    public async create(category: Category): Promise<CategoryView> {
        try {
            const document = await CategoryModel.create({ _id: category.id, name: category.name });
            return this.toView(document);
        } catch (error) {
            throw this.mapWriteError(error);
        }
    }

    public async updateName(category: Category): Promise<CategoryView> {
        try {
            const document = await CategoryModel.findByIdAndUpdate(
                category.id,
                { $set: { name: category.name } },
                { returnDocument: 'after', runValidators: true }
            ).exec();
            if (!document) {
                throw new NotFoundError('Category not found');
            }
            return this.toView(document);
        } catch (error) {
            throw this.mapWriteError(error);
        }
    }

    public withCategoryWriteGuard<T>(id: string, operation: (session: ClientSession) => Promise<T>): Promise<T> {
        return mongoose.connection.transaction(async session => {
            // An actual write coordinates deletion and new references on the same document.
            const result = await CategoryModel.updateOne(
                { _id: id }, { $inc: { referenceVersion: 1 } }, { session, timestamps: false }
            ).exec();
            if (result.matchedCount === 0) {
                throw new NotFoundError('Category not found');
            }
            return operation(session);
        }, { readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' }, readPreference: 'primary' });
    }

    public async delete(id: string): Promise<void> {
        await this.withCategoryWriteGuard(id, async session => {
            if (await this.blogReferences.hasCategoryReference(id, session)) {
                throw new ConflictError('Category is referenced by a blog');
            }
            await CategoryModel.deleteOne({ _id: id }, { session }).exec();
        });
    }
}
