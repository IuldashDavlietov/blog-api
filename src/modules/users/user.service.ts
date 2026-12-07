import type { PasswordHasher } from "../../shared/security/password.js";
import type { IUserRepository } from "./user.repository.js";
import type { RegisterUserInput, LoginUserInput, UpdateUserInput, ChangePasswordUserInput, } from "./user.validation.js";
import type { TokenService } from "../../shared/security/token.js";
import { User, isRole } from "./user.entity.js";
import type { Role } from "./user.entity.js";
import { AuthenticationError, ConflictError, ForbiddenError, NotFoundError, ValidationError } from "../../shared/error/app.errors.js";
import type { UserListQuery } from "./user.validation.js";
export class UserService {
    constructor(
        private readonly userRepository: IUserRepository,
        private readonly passwordHasher: PasswordHasher,
        private readonly generateId: () => string,
        private readonly tokenService: TokenService
    ) { }

    // Registartion
    public async register(input: RegisterUserInput) {
        const username = input.username.trim();
        const email = input.email.trim().toLowerCase();
        const existingUsername =
            await this.userRepository.findByUserName(username);
        if (existingUsername) {
            throw new ConflictError("Username is already taken");
        }
        const existingEmail =
            await this.userRepository.findByEmail(email);
        if (existingEmail) {
            throw new ConflictError("Email is already taken");
        }
        const passwordHash = await this.passwordHasher.hash(input.password);
        const user = new User({
            id: this.generateId(),
            username,
            email,
            passwordHash,
            firstName: input.firstName,
            lastName: input.lastName,
            isActive: true,
            role: 'User'
        })
        await this.userRepository.create(user)
        return user.getState()
    }

    // Authentication
    public async login(input: LoginUserInput): Promise<{ user: ReturnType<User['getState']>; accessToken: string }> {
        const username = input.username.trim();
        const user = await this.userRepository.findByUserName(username);
        if (!user) {
            throw new AuthenticationError('Invalid credentials')
        }
        const isPasswordValid = await this.passwordHasher.verify(user.getPasswordHash(), input.password)
        if (!isPasswordValid || !user.getState().isActive) {
            throw new AuthenticationError("Invalid credentials");
        }
        const accessToken = this.tokenService.sign(user.id);
        return {
            user: user.getState(),
            accessToken
        };
    };

    // Search by ID
    public async getById(id: string): Promise<ReturnType<User['getState']>> {
        const user = await this.userRepository.findById(id);
        if (!user) {
            throw new NotFoundError('User not found');
        }
        return user.getState()
    };

    // Retrieves a paginated list of users.
    public async getAll(query: UserListQuery) {
        const { items, total } = await this.userRepository.findAll(query);
        return {
            items,
            pagination: {
                page: query.page,
                limit: query.limit,
                total,
                totalPages: Math.ceil(total / query.limit)
            }
        };
    }

    // Update User
    public async updateProfile(id: string, input: UpdateUserInput): Promise<ReturnType<User['getState']>> {

        const user = await this.userRepository.findById(id);
        if (!user) {
            throw new NotFoundError('User not found');
        }

        const state = user.getState();
        const username = input.username?.trim() ?? state.username;
        const email = input.email?.trim().toLowerCase() ?? state.email;
        if (username !== state.username) {
            const existingUser =
                await this.userRepository.findByUserName(username);
            if (existingUser) {
                throw new ConflictError('Username is already taken');
            }
        }
        if (email !== state.email) {
            const existingUser =
                await this.userRepository.findByEmail(email);
            if (existingUser) {
                throw new ConflictError('Email is already taken');
            }
        }
        user.changeProfile({
            username,
            email,
            firstName: input.firstName ?? state.firstName,
            lastName: input.lastName ?? state.lastName
        });
        await this.userRepository.update(user);
        return user.getState();
    };

    // Change password
    public async changePassword(id: string, input: ChangePasswordUserInput): Promise<void> {
        const user = await this.userRepository.findById(id);
        if (!user) {
            throw new NotFoundError('User not found')
        }
        const isPasswordValid = await this.passwordHasher.verify(user.getPasswordHash(), input.currentPassword);
        if (!isPasswordValid) {
            throw new ForbiddenError('Invalid current password')
        }
        const newPasswordHash = await this.passwordHasher.hash(input.newPassword);
        user.changePasswordHash(newPasswordHash);

        await this.userRepository.update(user)
    };

    // Create user by administrator
    public async createUser(input: RegisterUserInput): Promise<ReturnType<User['getState']>> {
        return this.register(input);
    };

    // Delete user
    public async delete(id: string): Promise<void> {
        await this.userRepository.delete(id);
    }

    // Change user role
    public async changeRole(id: string, role: Role): Promise<ReturnType<User['getState']>> {
        if (!isRole(role)) {
            throw new ValidationError('Invalid role')
        }
        const user = await this.userRepository.findById(id)
        if (!user) {
            throw new NotFoundError('User not found');
        }
        if (role === 'Admin') {
            user.grantAdmin()
        } else {
            user.revokeAdmin()
        }
        await this.userRepository.update(user);
        return user.getState();
    };

    // Change account activity
    public async changeActivity(id: string, isActive: boolean): Promise<ReturnType<User['getState']>> {
        const user = await this.userRepository.findById(id);
        if (!user) {
            throw new NotFoundError('User not found');
        }
        if (isActive) {
            user.activate();
        } else {
            user.deactivate();
        }
        await this.userRepository.update(user);
        return user.getState();
    };
};