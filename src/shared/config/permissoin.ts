// RBAC: Role-Based Access Control
// A user has one role, a role has permissions, routes check permissions (not roles).

export const ROLES = ['Admin', 'User'] as const;
export type Role = (typeof ROLES)[number];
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
]


