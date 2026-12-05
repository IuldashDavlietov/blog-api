export const ROLES = ['Admin', 'User'] as const;
export type Role = (typeof ROLES)[number];
export const isRole = (value: unknown): value is Role => ROLES.some((role) => role === value);

type ProfileChanges = {
    username?: string
    email?: string
    firstName?: string
    lastName?: string
}

export type UserProps = {
    id: string
    username: string
    passwordHash: string
    email: string
    firstName: string
    lastName: string
    isActive: boolean
    role: Role
}

export class User {
    public readonly id: string
    private username: string
    private passwordHash: string
    private email: string
    private firstName: string
    private lastName: string
    private isActive: boolean
    private role:Role

    constructor(props: UserProps) {
        this.id = props.id
        this.username = props.username
        this.passwordHash = props.passwordHash
        this.email = props.email
        this.firstName = props.firstName
        this.lastName = props.lastName
        this.isActive = props.isActive
        this.role = props.role

        this.initialize()
    }

    private prepareRequiredString(value: string, field: string): string {
        if (typeof value !== 'string') {
            throw new Error(`${field} must be a string`)
        }
        const normalized = value.trim()
        if (normalized.length === 0) {
            throw new Error(`${field} cannot be empty`)
        }
        return normalized
    }

    private prepareEmail(email: string): string {
        const normalized = this.prepareRequiredString(email, 'Email').toLowerCase();
        const pattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

        if (!pattern.test(normalized)) {
            throw new Error('Invalid email format')
        }
        return normalized
    }
    // Create User
    private applyProfile(username: string, email: string, firstName: string, lastName: string): void {
        const preparedUsername = this.prepareRequiredString(username, 'Username');
        const preparedEmail = this.prepareEmail(email)
        const preparedFirstName = this.prepareRequiredString(firstName, 'First name');
        const preparedLastName = this.prepareRequiredString(lastName, 'Last name');

        this.username = preparedUsername;
        this.email = preparedEmail;
        this.firstName = preparedFirstName;
        this.lastName = preparedLastName;
    }

    // Change User
    public changeProfile(changes: ProfileChanges): void {
        const {
            username = this.username,
            email = this.email,
            firstName = this.firstName,
            lastName = this.lastName
        } = changes

        this.applyProfile(username, email, firstName, lastName)
    };

    // isActive
    public activate(): void {
        this.isActive = true
    };
    public deactivate(): void {
        this.isActive = false
    };

    // Permissions
    public grantAdmin(): void {
        this.role = 'Admin'
    };

    public revokeAdmin(): void {
        this.role = 'User'
    };

    private validateRole(role: Role): void {
        if (!isRole(role)) {
            throw new Error('Invalid user role')
        }
    };

    // passwordHash:
    private validatePasswordHash(passwordHash: string): void {
        if (typeof passwordHash !== 'string') {
            throw new Error('Password must be a string')
        }
        if (passwordHash.trim().length === 0) {
            throw new Error('Password hash cannot be empty')
        }
    };

    public changePasswordHash(passwordHash: string): void {
        this.validatePasswordHash(passwordHash)
        this.passwordHash = passwordHash
    };

    // Initialize
    private initialize(): void {
        if (typeof this.id !== 'string') {
            throw new Error('ID must be a string')
        }
        if (this.id.trim().length === 0) {
            throw new Error('User ID cannot be empty')
        }
        if (typeof this.isActive !== 'boolean') {
            throw new Error('Invalid isActive')
        }

        this.validateRole(this.role)
        this.validatePasswordHash(this.passwordHash)
        this.applyProfile(
            this.username,
            this.email,
            this.firstName,
            this.lastName
        )
    };

    // Read State
    public getState() {
        return {
            id: this.id,
            username: this.username,
            email: this.email,
            firstName: this.firstName,
            lastName: this.lastName,
            isActive: this.isActive,
            role: this.role
        }
    };

    // TODO(security): isolate credential access from the User entity.
    public getPasswordHash(): string {
        return this.passwordHash
    }
};