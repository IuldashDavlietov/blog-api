import { User } from "./user.entity.js";
import UserModel from "./user.model.js";
import type { UserData } from "./user.model.js";

type UserPersistenceData = Omit<UserData, 'createdAt' | 'updatedAt'>;
type UserDocument = InstanceType<typeof UserModel>;

export interface IUserRepository {
    findById(id: string): Promise<User | null>;
    findByEmail(email: string): Promise<User | null>;
    findByUserName(username: string): Promise<User | null>;
    create(user: User): Promise<void>;
    update(user: User): Promise<void>;
}

export class MongoUserRepository implements IUserRepository {

    //  // Mapper: Database -> Domain Entity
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

    public async findById(id: string): Promise<User | null> {
        const document = await UserModel.findById(id).select('+passwordHash').exec();
        if (!document) {
            return null
        }
        return this.toEntity(document)
    };

    public async findByEmail(email: string): Promise<User | null> {
        const document = await UserModel.findOne({ email }).select('+passwordHash').exec();
        if (!document) {
            return null
        }
        return this.toEntity(document)
    };

    public async findByUserName(username: string): Promise<User | null> {
        const document = await UserModel.findOne({ username }).select('+passwordHash').exec();
        if (!document) {
            return null;
        }
        return this.toEntity(document)
    };

    // Mapper: Domain Entity -> Persistence Data
    private toPersistence(user: User): UserPersistenceData {
        const { id, ...state } = user.getState()
        return {
            ...state,
            passwordHash: user.getPasswordHash()
        }
    }

    public async create(user: User): Promise<void> {
        await UserModel.create({
            _id: user.id,
            ...this.toPersistence(user)
        })
    }

    public async update(user: User): Promise<void> {
        const result = await UserModel.updateOne(
            { _id: user.id },
            { $set: this.toPersistence(user) },
            { runValidators: true }
        ).exec()

        if (result.matchedCount === 0) {
            throw new Error('User not found');
        }
    }
};
