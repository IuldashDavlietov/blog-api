import { mongo } from "mongoose";
import { ConflictError, NotFoundError } from "../../shared/error/app.errors.js";
import { User } from "./user.entity.js";
import type { UserProps } from "./user.entity.js";
import UserModel from "./user.model.js";
import type { UserData } from "./user.model.js";
import type { QueryFilter } from "mongoose";
import type { UserListQuery } from "./user.validation.js";

type UserPersistenceData = Omit<UserData, 'createdAt' | 'updatedAt'>;
type UserDocument = InstanceType<typeof UserModel>;
type UserChanges = Partial<Pick<UserProps, 'username' | 'email' | 'firstName' | 'lastName' | 'role' | 'isActive'>>;

export async function ensureUserIndexes(): Promise<void> {
    await UserModel.createIndexes();
}

function duplicateUserConflict(error: unknown): ConflictError | undefined {
    if (!(error instanceof mongo.MongoServerError) || error.code !== 11000) {
        return;
    }
    const keyPattern: unknown = error.keyPattern;
    if (typeof keyPattern === 'object' && keyPattern !== null) {
        if (Object.hasOwn(keyPattern, 'username')) {
            return new ConflictError('Username is already taken');
        }
        if (Object.hasOwn(keyPattern, 'email')) {
            return new ConflictError('Email is already taken');
        }
    }
    return new ConflictError('Resource already exists');
}

// Represents the result of a paginated user query.
export type UserListResult = {
    items: ReturnType<User['getState']>[];
    total: number;
};

export interface IUserRepository {
    findById(id: string): Promise<User | null>;
    findByEmail(email: string): Promise<User | null>;
    findByUserName(username: string): Promise<User | null>;
    findAll(query: UserListQuery): Promise<UserListResult>;
    create(user: User): Promise<void>;
    update(id: string, changes: UserChanges): Promise<User>;
    changePassword(id: string, expectedHash: string, passwordHash: string): Promise<void>;
    initializeAdministrator(user: User): Promise<boolean>;
    delete(id: string): Promise<void>;
}

export class MongoUserRepository implements IUserRepository {

    // Mapper: Database -> Domain Entity
    private toEntity(document: UserDocument): User {
        return new User({
            id: document._id.toString(),
            username: document.username,
            passwordHash: document.passwordHash,
            email: document.email,
            firstName: document.firstName,
            lastName: document.lastName,
            isActive: document.isActive,
            role: document.role
        })
    }

    // get users by ID
    public async findById(id: string): Promise<User | null> {
        const document = await UserModel.findById(id).select('+passwordHash').exec();
        if (!document) {
            return null
        }
        return this.toEntity(document)
    };

    // Get users by email
    public async findByEmail(email: string): Promise<User | null> {
        const document = await UserModel.findOne({ email }).select('+passwordHash').exec();
        if (!document) {
            return null
        }
        return this.toEntity(document)
    };

    // Get users by name
    public async findByUserName(username: string): Promise<User | null> {
        const document = await UserModel.findOne({ username }).select('+passwordHash').exec();
        if (!document) {
            return null;
        }
        return this.toEntity(document)
    };

    // Retrieves users with filtering, searching, sorting and pagination.
    public async findAll(query: UserListQuery): Promise<UserListResult> {
        const filter: QueryFilter<UserData> = {};

        // Filtering
        if (query.role !== undefined) {
            filter.role = query.role;
        }
        if (query.isActive !== undefined) {
            filter.isActive = query.isActive;
        }

        // Searching
        if (query.search !== undefined) {
            const escapedSearch = query.search.replace(
                /[.*+?^${}()|[\]\\]/g,
                '\\$&'
            );
            const pattern = new RegExp(escapedSearch, 'i');
            filter.$or = [
                { username: pattern },
                { email: pattern },
                { firstName: pattern },
                { lastName: pattern }
            ];
        }

        // Sorting and pagination
        const direction = query.order === 'asc' ? 1 : -1;
        const skip = (query.page - 1) * query.limit;
        const [documents, total] = await Promise.all([
            UserModel.find(filter)
                .select('_id username email firstName lastName isActive role')
                .sort({
                    [query.sortBy]: direction,
                    _id: direction
                })
                .skip(skip)
                .limit(query.limit)
                .exec(),
            UserModel.countDocuments(filter).exec()
        ]);

        // Map documents to safe user representations
        return {
            items: documents.map(document => ({
                id: document._id.toString(),
                username: document.username,
                email: document.email,
                firstName: document.firstName,
                lastName: document.lastName,
                isActive: document.isActive,
                role: document.role
            })),
            total
        };
    }

    // Mapper: Domain Entity -> Persistence Data
    private toPersistence(user: User): UserPersistenceData {
        const { id, ...state } = user.getState()
        return {
            ...state,
            passwordHash: user.getPasswordHash()
        }
    }
    // Create user
    public async create(user: User): Promise<void> {
        try {
            await UserModel.create({ _id: user.id, ...this.toPersistence(user) });
        } catch (error) {
            throw duplicateUserConflict(error) ?? error;
        }
    }

    public async update(id: string, changes: UserChanges): Promise<User> {
        try {
            const document = await UserModel.findByIdAndUpdate(
                id,
                { $set: changes },
                { returnDocument: 'after', runValidators: true }
            ).select('+passwordHash').exec();
            if (!document) {
                throw new NotFoundError('User not found');
            }
            return this.toEntity(document);
        } catch (error) {
            throw duplicateUserConflict(error) ?? error;
        }
    }

    public async changePassword(id: string, expectedHash: string, passwordHash: string): Promise<void> {
        const result = await UserModel.updateOne(
            { _id: id, passwordHash: expectedHash },
            { $set: { passwordHash } },
            { runValidators: true }
        ).exec();
        if (result.matchedCount !== 0) {
            return;
        }
        if (!await UserModel.exists({ _id: id })) {
            throw new NotFoundError('User not found');
        }
        throw new ConflictError('Password changed concurrently');
    }

    public async initializeAdministrator(user: User): Promise<boolean> {
        // A fixed ID makes repeated and concurrent bootstrap commands share one insert target.
        if (await UserModel.exists({ $or: [{ _id: user.id }, { role: 'Admin' }] })) {
            return false;
        }
        try {
            const now = new Date();
            const result = await UserModel.updateOne(
                { _id: user.id },
                { $setOnInsert: { ...this.toPersistence(user), createdAt: now, updatedAt: now } },
                { upsert: true, runValidators: true, timestamps: false }
            ).exec();
            return result.upsertedCount === 1;
        } catch (error) {
            const conflict = duplicateUserConflict(error);
            if (!conflict) {
                throw error;
            }
            if (await UserModel.exists({ _id: user.id })) {
                return false;
            }
            throw conflict;
        }
    }

    // Delete user
    public async delete(id: string): Promise<void> {
        const result = await UserModel.deleteOne({
            _id: id
        }).exec();
        if (result.deletedCount === 0) {
            throw new NotFoundError('User not found');
        }
    }
};
