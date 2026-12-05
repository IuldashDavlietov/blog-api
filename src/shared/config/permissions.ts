import type {Role} from "../../modules/users/user.entity.js";
import { isRole } from "../../modules/users/user.entity.js";

// RBAC: Role-Based Access Control

export type Action = 'read' | 'create' | 'update' | 'delete';
export type Resource = 'blogs' | 'comments' | 'categories' | 'users';

// "action:resource", for example "delete:users". TypeScript catches spelling mistakes.
export type Permission = `${Action}:${Resource}`;

const userPermissions: Permission[] = [
    // blogs
    'read:blogs',
    'create:blogs',
    'update:blogs',
    'delete:blogs',

    // categories
    'read:categories',

    // comments
    'read:comments',
    'create:comments',
    'delete:comments',
    'update:comments',

    // users
    'read:users',
    'update:users',
    'delete:users'
];

const adminPermissions: Permission[] = [
    ...userPermissions,

    // categoies
    'update:categories',
    'create:categories',
    'delete:categories',

    // users
    'create:users'
];

export const ROLE_PERMISSIONS: Readonly<Record<Role, readonly Permission[]>> = {
    User: userPermissions,
    Admin: adminPermissions
}

// An unknown role gets no permissions.
export const getPermissions = (role: unknown): readonly Permission[] => {
    if (isRole(role)) {
        return ROLE_PERMISSIONS[role];
    }
    return [];
};

export const hasPermission = (role: unknown, permission: Permission): boolean =>
  getPermissions(role).includes(permission);

