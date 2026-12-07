import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { createServer } from 'node:net';
import { after, before, beforeEach, test } from 'node:test';
import { promisify } from 'node:util';
import mongoose from 'mongoose';
import { User } from '../src/modules/users/user.entity.js';
import UserModel from '../src/modules/users/user.model.js';
import { ensureUserIndexes, MongoUserRepository } from '../src/modules/users/user.repository.js';
import { UserService } from '../src/modules/users/user.service.js';
import { ConflictError } from '../src/shared/error/app.errors.js';
import { Argon2PasswordHasher } from '../src/shared/security/password.js';

const baseUri = process.env.USERS_TEST_MONGO_URI ?? '';
assert.ok(/^mongodb:\/\/127\.0\.0\.1:\d+\/?$/.test(baseUri),
    'Set USERS_TEST_MONGO_URI to a disposable local MongoDB instance');
const dbName = `blog_api_test_${randomUUID().replaceAll('-', '')}`;
const databaseUri = `${baseUri.replace(/\/$/, '')}/${dbName}`;
const id = () => new mongoose.Types.ObjectId().toHexString();
const repository = new MongoUserRepository();
const passwordHasher = new Argon2PasswordHasher();
const tokenService = {
    sign: () => { throw new Error('Unexpected token signing'); },
    verify: () => { throw new Error('Unexpected token verification'); }
};
const service = new UserService(repository, passwordHasher, id, tokenService);
const password = () => `Aa1!${randomBytes(12).toString('hex')}`;
const runNode = promisify(execFile);

function newUser(username: string, email: string, passwordHash = 'unused-fixture-hash') {
    return new User({ id: id(), username, email, passwordHash, role: 'User', isActive: true,
        firstName: 'First', lastName: 'Last' });
}

async function configureAdmin(username: string, adminPassword: string): Promise<string> {
    const { stdout } = await runNode(process.execPath, ['--import', 'tsx', 'src/bootstrap-admin.ts'], {
        env: {
            NODE_ENV: 'test',
            MONGODB_URI: databaseUri,
            JWT_SECRET: randomBytes(32).toString('hex'),
            BOOTSTRAP_ADMIN_USERNAME: username,
            BOOTSTRAP_ADMIN_EMAIL: `${username}@example.com`,
            BOOTSTRAP_ADMIN_PASSWORD: adminPassword,
            BOOTSTRAP_ADMIN_FIRST_NAME: 'First',
            BOOTSTRAP_ADMIN_LAST_NAME: 'Admin'
        },
        timeout: 15_000
    });
    return stdout;
}

async function assertStartupFailure(mongoUri: string, port: number, stage: string) {
    await assert.rejects(runNode(process.execPath, ['--import', 'tsx', 'src/index.ts'], {
        env: { NODE_ENV: 'test', MONGODB_URI: mongoUri, JWT_SECRET: randomBytes(32).toString('hex'), PORT: String(port) },
        timeout: 15_000
    }), (error: unknown) => {
        assert.ok(error instanceof Error && 'stdout' in error && 'code' in error);
        assert.equal(error.code, 1);
        const output = String(error.stdout);
        assert.equal(output.match(/Application startup failed/g)?.length, 1);
        assert.ok(output.includes(`"stage":"${stage}"`));
        assert.doesNotMatch(output, /HTTP server listening|Database connection failed/);
        return true;
    });
}

before(async () => {
    await mongoose.connect(databaseUri, { serverSelectionTimeoutMS: 3000 });
    await ensureUserIndexes();
});

beforeEach(async () => {
    await UserModel.deleteMany({});
});

after(async () => {
    try {
        if (mongoose.connection.readyState === 1 && mongoose.connection.name === dbName) {
            await mongoose.connection.dropDatabase();
        }
    } finally {
        await mongoose.disconnect();
    }
});

test('username and email unique indexes reject concurrent inserts with safe conflicts', async () => {
    const indexes = await UserModel.listIndexes();
    for (const field of ['username', 'email']) {
        assert.ok(indexes.some(index => index.unique && index.key[field] === 1));
    }

    for (const [first, second, message] of [
        [newUser('same-name', 'one@example.com'), newUser('same-name', 'two@example.com'), 'Username is already taken'],
        [newUser('another-name', 'same@example.com'), newUser('different-name', 'SAME@example.com'), 'Email is already taken']
    ] as const) {
        const writes = await Promise.allSettled([repository.create(first), repository.create(second)]);
        assert.equal(writes.filter(write => write.status === 'fulfilled').length, 1);
        const failed = writes.find(write => write.status === 'rejected');
        assert.ok(failed?.reason instanceof ConflictError);
        assert.equal(failed.reason.message, message);
    }
    const target = newUser('patch-user', 'patch@example.com');
    await repository.create(target);
    await assert.rejects(service.updateProfile(target.id, { email: 'SAME@example.com' }),
        { message: 'Email is already taken' });
});

test('a late profile update preserves newer role, activity, password and omitted profile fields', { timeout: 10_000 }, async () => {
    const originalPassword = password();
    const replacementPassword = password();
    const user = newUser('profile-race', 'profile@example.com', await passwordHasher.hash(originalPassword));
    await repository.create(user);

    const profileRead = Promise.withResolvers<void>();
    const releaseProfile = Promise.withResolvers<void>();
    class PausedProfileRepository extends MongoUserRepository {
        override async update(userId: string, changes: Parameters<MongoUserRepository['update']>[1]) {
            profileRead.resolve();
            await releaseProfile.promise;
            return super.update(userId, changes);
        }
    }
    const pausedService = new UserService(new PausedProfileRepository(), passwordHasher, id, tokenService);
    const profileUpdate = pausedService.updateProfile(user.id, { firstName: 'Updated' });
    try {
        await Promise.race([profileRead.promise, profileUpdate]);
        await Promise.all([
            service.changeRole(user.id, 'Admin'),
            service.changeActivity(user.id, false),
            service.updateProfile(user.id, { lastName: 'Also updated' }),
            service.changePassword(user.id, { currentPassword: originalPassword, newPassword: replacementPassword })
        ]);
    } finally {
        releaseProfile.resolve();
    }
    const updated = await profileUpdate;
    assert.equal(updated.firstName, 'Updated');
    assert.equal(updated.lastName, 'Also updated');
    assert.equal(updated.role, 'Admin');
    assert.equal(updated.isActive, false);
    assert.equal(Object.hasOwn(updated, 'passwordHash'), false);
    const stored = await repository.findById(user.id);
    assert.ok(stored);
    assert.equal(await passwordHasher.verify(stored.getPasswordHash(), replacementPassword), true);
});

test('only one concurrent password change can use the same verified hash', { timeout: 10_000 }, async () => {
    const original = password();
    const user = newUser('password-race', 'race@example.com', await passwordHasher.hash(original));
    await repository.create(user);

    const ready = Promise.withResolvers<void>();
    let writes = 0;
    class PausedPasswordRepository extends MongoUserRepository {
        override async changePassword(userId: string, expectedHash: string, passwordHash: string) {
            writes += 1;
            if (writes === 2) {
                ready.resolve();
            }
            await ready.promise;
            return super.changePassword(userId, expectedHash, passwordHash);
        }
    }
    const concurrentService = new UserService(new PausedPasswordRepository(), passwordHasher, id, tokenService);
    const replacements = [password(), password()];
    const results = await Promise.allSettled(replacements.map(newPassword =>
        concurrentService.changePassword(user.id, { currentPassword: original, newPassword })));
    assert.equal(results.filter(result => result.status === 'fulfilled').length, 1);
    const failed = results.find(result => result.status === 'rejected');
    assert.ok(failed?.reason instanceof ConflictError);
    assert.equal(failed.reason.message, 'Password changed concurrently');

    const winner = replacements[results.findIndex(result => result.status === 'fulfilled')];
    const stored = await repository.findById(user.id);
    assert.ok(stored && winner);
    assert.equal(await passwordHasher.verify(stored.getPasswordHash(), winner), true);
});

test('concurrent bootstrap commands insert one administrator and retries preserve its credentials', async () => {
    const candidates = [
        { username: 'first-admin', password: password() },
        { username: 'second-admin', password: password() }
    ];
    const results = await Promise.all(candidates.map(candidate => configureAdmin(candidate.username, candidate.password)));
    assert.equal(results.filter(result => result.includes('Administrator initialized')).length, 1);
    assert.equal(results.filter(result => result.includes('Administrator initialization skipped')).length, 1);
    assert.equal(await UserModel.countDocuments({ role: 'Admin' }), 1);

    const winner = candidates[results.findIndex(result => result.includes('Administrator initialized'))];
    assert.ok(winner);
    const admin = await repository.findByUserName(winner.username);
    assert.ok(admin);
    assert.equal(admin.getState().isActive, true);
    assert.equal(await passwordHasher.verify(admin.getPasswordHash(), winner.password), true);
    await service.changeRole(admin.id, 'User');
    await service.changeActivity(admin.id, false);
    assert.match(await configureAdmin(winner.username, password()), /Administrator initialization skipped/);
    const stored = await repository.findById(admin.id);
    assert.ok(stored);
    assert.equal(stored.getState().isActive, false);
    assert.equal(stored.getState().role, 'User');
    assert.equal(await passwordHasher.verify(stored.getPasswordHash(), winner.password), true);
});

test('bootstrap refuses to promote an ordinary account with conflicting credentials', async () => {
    const user = newUser('taken-admin', 'taken-admin@example.com');
    await repository.create(user);
    await assert.rejects(configureAdmin('taken-admin', password()), (error: unknown) => {
        assert.ok(error instanceof Error && 'stdout' in error && 'code' in error);
        assert.equal(error.code, 1);
        assert.match(String(error.stdout), /Administrator initialization conflicts with an existing user/);
        return true;
    });
    assert.equal(await UserModel.countDocuments({ role: 'Admin' }), 0);
    assert.equal((await repository.findById(user.id))?.getState().role, 'User');
});

test('bootstrap skips initialization when an administrator already exists', async () => {
    const existing = newUser('existing-admin', 'existing-admin@example.com');
    existing.grantAdmin();
    await repository.create(existing);
    assert.match(await configureAdmin('new-admin', password()), /Administrator initialization skipped/);
    assert.equal(await UserModel.countDocuments({ role: 'Admin' }), 1);
    assert.equal(await repository.findByUserName('new-admin'), null);
});

test('startup logs a connection failure once and exits unsuccessfully', async () => {
    await assertStartupFailure('invalid://127.0.0.1', 3000, 'database connection');
});

test('startup logs a bind failure once, closes the database connection and exits', async () => {
    const occupied = createServer();
    await new Promise<void>(resolve => occupied.listen(0, '127.0.0.1', resolve));
    try {
        const address = occupied.address();
        assert.ok(address && typeof address !== 'string');
        await assertStartupFailure(databaseUri, address.port, 'HTTP listen');
    } finally {
        await occupied[Symbol.asyncDispose]();
    }
});

test('startup fails before listening when existing data violates uniqueness', async () => {
    await UserModel.collection.dropIndexes();
    await UserModel.collection.insertMany([
        { username: 'duplicate', email: 'one@example.com' },
        { username: 'duplicate', email: 'two@example.com' }
    ]);
    await assert.rejects(ensureUserIndexes(), { code: 11000 });
    await assertStartupFailure(databaseUri, 3000, 'Users index creation');
});
