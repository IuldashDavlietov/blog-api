import type { PasswordHasher } from '../../shared/security/password.js';
import { User } from './user.entity.js';
import type { IUserRepository } from './user.repository.js';
import type { RegisterUserInput } from './user.validation.js';

// Dedicated ID for the one-time bootstrap. Regular users receive generated ObjectIds.
const BOOTSTRAP_ADMIN_ID = 'ffffffffffffffffffffffff';

export async function initializeAdministrator(
    input: RegisterUserInput,
    repository: Pick<IUserRepository, 'initializeAdministrator'>,
    passwordHasher: PasswordHasher
): Promise<boolean> {
    const { password, ...profile } = input;
    const administrator = new User({
        ...profile,
        id: BOOTSTRAP_ADMIN_ID,
        passwordHash: await passwordHasher.hash(password),
        role: 'Admin',
        isActive: true
    });
    return repository.initializeAdministrator(administrator);
}
