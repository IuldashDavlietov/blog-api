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
    isStaff: boolean
    isAdmin: boolean
}

export class User {
    public readonly id: string
    private username: string
    private passwordHash: string
    private email: string
    private firstName: string
    private lastName: string
    private isActive: boolean
    private isStaff: boolean
    private isAdmin: boolean

    constructor(props: UserProps) {
        this.id = props.id
        this.username = props.username
        this.passwordHash = props.passwordHash
        this.email = props.email
        this.firstName = props.firstName
        this.lastName = props.lastName
        this.isActive = props.isActive
        this.isStaff = props.isStaff
        this.isAdmin = props.isAdmin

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
    }

    // isActive
    public activate(): void {
        this.isActive = true
    }
    public deactivate(): void {
        this.isActive = false
    }

    //isAdmin & isStaff
    public grantAdmin(): void {
        this.isStaff = true
        this.isAdmin = true
    }
    public revokeAdmin(): void {
        this.isAdmin = false
    }
    public grantStaff(): void {
        this.isStaff = true
    }
    public revokeStaff(): void {
        this.isAdmin = false
        this.isStaff = false
    }

    private validateRole(isStaff: boolean, isAdmin: boolean): void {
        if (isAdmin && !isStaff) {
            throw new Error('Admin must have Staff status')
        }
    }

    // passwordHash:
    private validatePasswordHash(passwordHash: string): void {
        if (typeof passwordHash !== 'string') {
            throw new Error('Password must be a string')
        }
        if (passwordHash.trim().length === 0) {
            throw new Error('Password hash cannot be empty')
        }
    }

    public changePasswordHash(passwordHash: string): void {
        this.validatePasswordHash(passwordHash)
        this.passwordHash = passwordHash
    }

    // Initialize
    private initialize(): void {
          if (typeof this.id !== 'string') {
            throw new Error('ID must be a string')
        }
        if (this.id.trim().length === 0) {
            throw new Error('User ID cannot be empty')
        }
        if (
            typeof this.isActive !== 'boolean' ||
            typeof this.isStaff !== 'boolean' ||
            typeof this.isAdmin !== 'boolean'
        ) {
            throw new Error('Invalid user status or role')
        }

        this.validateRole(this.isStaff, this.isAdmin)
        this.validatePasswordHash(this.passwordHash)

        this.applyProfile(
            this.username,
            this.email,
            this.firstName,
            this.lastName
        )
    }

    // Read State
    public getState() {
        return {
            id: this.id,
            username: this.username,
            email: this.email,
            firstName: this.firstName,
            lastName: this.lastName,
            isActive: this.isActive,
            isStaff: this.isStaff,
            isAdmin: this.isAdmin
        }
    }
} 