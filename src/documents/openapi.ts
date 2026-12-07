import { objectSchema, schemaRef, schemas } from './openapi.schemas.js';

type SchemaName = keyof typeof schemas;
type Tag = 'System' | 'Users' | 'Categories' | 'Blogs' | 'Comments';

const json = (schema: object) => ({ 'application/json': { schema } });
const response = (description: string, schema?: object) => ({
    description, ...(schema ? { content: json(schema) } : {})
});
const error = (description: string) => response(description, schemaRef('Error'));
const idParameter = {
    name: 'id', in: 'path', required: true, description: 'Resource ID.', schema: schemaRef('ObjectId')
};
const query = (name: string, schema: object, description: string) =>
    ({ name, in: 'query', required: false, description, schema });
const booleanQuery = { type: 'boolean' };
const collectionParams = (sortFields: string[], description: string) => [
    query('page', { type: 'integer', minimum: 1, maximum: 10000, default: 1 },
        'Page number. Use decimal digits without leading zeros.'),
    query('limit', { type: 'integer', minimum: 1, maximum: 100, default: 20 },
        'Page size. Use decimal digits without leading zeros.'),
    query('search', { type: 'string', minLength: 1, maxLength: 100 }, 'Literal case-insensitive substring. ' + description),
    query('sortBy', { type: 'string', enum: sortFields, default: 'createdAt' }, 'Sort field. Resource ID breaks ties.'),
    query('order', { type: 'string', enum: ['asc', 'desc'], default: 'asc' }, 'Direction for both the sort field and ID.')
];

type OperationOptions = {
    operationId: string;
    summary: string;
    description: string;
    public?: boolean;
    byId?: boolean;
    forbidden?: string;
    notFound?: string;
    conflict?: string;
    rateLimited?: string;
    invalidCredentials?: boolean;
    body?: SchemaName;
    result?: SchemaName;
    status?: 200 | 201 | 204;
    parameters?: object[];
    list?: boolean;
    bareResponse?: boolean;
};

function operation(tag: Tag, options: OperationOptions) {
    const status = options.status ?? 200;
    const entity = options.result ? schemaRef(options.result) : undefined;
    const success = { type: 'boolean', enum: [true] };
    const schema = !entity || options.bareResponse ? entity : options.list
        ? objectSchema({
            success, data: { type: 'array', items: entity }, pagination: schemaRef('Pagination')
        })
        : objectSchema({ success, data: entity });
    const parameters = [...(options.byId ? [idParameter] : []), ...(options.parameters ?? [])];
    return {
        tags: [tag],
        operationId: options.operationId,
        summary: options.summary,
        description: options.description,
        ...(options.public ? { security: [] } : {}),
        ...(parameters.length ? { parameters } : {}),
        ...(options.body ? { requestBody: { required: true, content: json(schemaRef(options.body)) } } : {}),
        responses: {
            [status]: response(status === 204 ? 'Completed successfully. No response body.' : status === 201 ? 'Created.' : 'Successful response.', schema),
            ...(options.body || options.byId || options.list ? {
                400: response('Invalid input, identifier, or JSON. Field validation returns an errors array.', {
                    oneOf: [schemaRef('Error'), schemaRef('ValidationError')]
                })
            } : {}),
            ...(!options.public || options.invalidCredentials ? {
                401: {
                    ...error(options.invalidCredentials ? 'Invalid credentials or inactive account.' : 'Missing, invalid or expired JWT, or inactive account.'),
                    headers: { 'WWW-Authenticate': { schema: { type: 'string', enum: ['Bearer'] } } }
                }
            } : {}),
            ...(options.forbidden ? { 403: error(options.forbidden) } : {}),
            ...(options.notFound ? { 404: error(options.notFound) } : {}),
            ...(options.conflict ? { 409: error(options.conflict) } : {}),
            ...(options.body ? {
                413: error('JSON body exceeds 100 KB.'),
                415: error('Unsupported request body charset or content encoding.')
            } : {}),
            ...(options.rateLimited ? { 429: {
                ...error(options.rateLimited),
                headers: { 'Retry-After': { description: 'Seconds until the next attempt is allowed.', schema: { type: 'integer' } } }
            } } : {}),
            ...(!options.bareResponse ? { 500: error('Unexpected application error.') } : {})
        }
    };
}

const adminOnly = 'Administrator access is required.';
const userMissing = 'User not found.';
const categoryMissing = 'Category not found.';
const categoryConflict = 'The category name is already in use.';
const userConflict = 'The username or email is already in use.';
const blogMissing = 'Blog not found or hidden from the caller.';
const commentMissing = 'Comment not found or its parent blog is hidden from the caller.';
const blogVisibility = 'Users can see published blogs and their own drafts. Administrators can see every blog.';
const commentVisibility = 'Users can see comments on published blogs and their own drafts. Administrators can see comments on every blog.';
const blogOwnership = 'Only the author or an administrator can edit or delete a blog.';
const commentOwnership = 'Only the comment author or an administrator with access to the parent blog can edit or delete a comment.';

export const openapi = {
    openapi: '3.0.3',
    info: {
        title: 'Blog API',
        version: '1.0.0',
        description: 'For interactive authentication, execute POST /users/login and copy data.accessToken into Authorize. The UI adds the Bearer prefix. Enter only the token.'
    },
    servers: [{ url: '/' }],
    security: [{ bearerAuth: [] }],
    tags: ['System', 'Users', 'Categories', 'Blogs', 'Comments'].map(name => ({ name })),
    paths: {
        '/health': {
            get: operation('System', { operationId: 'health', summary: 'Check HTTP liveness',
                description: 'Public liveness response. It does not check the database.', public: true, result: 'Health', bareResponse: true })
        },
        '/users/register': {
            post: operation('Users', { operationId: 'registerUser', summary: 'Register a user',
                description: 'Public. Creates an active account with the User role.', public: true, body: 'RegisterUser',
                status: 201, result: 'User', conflict: userConflict, rateLimited: 'At most 5 registration requests per IP per hour per process.' })
        },
        '/users/login': {
            post: operation('Users', { operationId: 'login', summary: 'Log in and obtain an access token',
                description: 'Public. Send a username and password. Copy data.accessToken into Authorize. Tokens expire after 15 minutes.',
                public: true, body: 'Login', result: 'LoginResult', invalidCredentials: true,
                rateLimited: 'At most 10 login requests per IP per 15 minutes per process.' })
        },
        '/users': {
            get: operation('Users', { operationId: 'listUsers', summary: 'List users', description: adminOnly,
                result: 'User', list: true, forbidden: adminOnly, parameters: [
                    ...collectionParams(['username', 'email', 'firstName', 'lastName', 'createdAt', 'updatedAt'],
                        'Matches username, email, first name or last name.'),
                    query('role', { type: 'string', enum: ['Admin', 'User'] }, 'Filter by role.'),
                    query('isActive', booleanQuery, 'Filter by activity. Send true or false.')
                ] }),
            post: operation('Users', { operationId: 'createUser', summary: 'Create a user as administrator',
                description: 'Administrator only. Creates an active account with the User role.', body: 'RegisterUser',
                status: 201, result: 'User', forbidden: adminOnly, conflict: userConflict })
        },
        '/users/{id}': {
            get: operation('Users', { operationId: 'getUser', summary: 'Read a user profile',
                description: 'Account owner or administrator.', byId: true, result: 'User', forbidden: 'Owner or administrator access is required.', notFound: userMissing }),
            patch: operation('Users', { operationId: 'updateProfile', summary: 'Update a user profile',
                description: 'Account owner or administrator. An empty object leaves the profile unchanged.', byId: true,
                body: 'UpdateProfile', result: 'User', forbidden: 'Owner or administrator access is required.', notFound: userMissing, conflict: userConflict })
        },
        '/users/{id}/password': {
            patch: operation('Users', { operationId: 'changePassword', summary: 'Change a password',
                description: 'Only the account owner can change their password. Requires the current password.',
                byId: true, body: 'ChangePassword', status: 204, forbidden: 'Caller is not the account owner or the current password is incorrect.',
                notFound: userMissing, conflict: 'The password was changed concurrently.' })
        },
        '/users/{id}/role': {
            patch: operation('Users', { operationId: 'changeUserRole', summary: 'Change a user role', description: adminOnly,
                byId: true, body: 'ChangeRole', result: 'User', forbidden: adminOnly, notFound: userMissing })
        },
        '/users/{id}/activity': {
            patch: operation('Users', { operationId: 'changeUserActivity', summary: 'Change user activity', description: adminOnly,
                byId: true, body: 'ChangeActivity', result: 'User', forbidden: adminOnly, notFound: userMissing })
        },
        '/categories': {
            get: operation('Categories', { operationId: 'listCategories', summary: 'List categories', description: 'Authenticated User or Admin.',
                result: 'Category', list: true, parameters: collectionParams(['name', 'createdAt', 'updatedAt'], 'Matches the category name.') }),
            post: operation('Categories', { operationId: 'createCategory', summary: 'Create a category', description: adminOnly,
                body: 'CategoryBody', status: 201, result: 'Category', forbidden: adminOnly, conflict: categoryConflict })
        },
        '/categories/{id}': {
            get: operation('Categories', { operationId: 'getCategory', summary: 'Read a category', description: 'Authenticated User or Admin.',
                byId: true, result: 'Category', notFound: categoryMissing }),
            patch: operation('Categories', { operationId: 'renameCategory', summary: 'Rename a category', description: adminOnly,
                byId: true, body: 'CategoryBody', result: 'Category', forbidden: adminOnly, notFound: categoryMissing, conflict: categoryConflict }),
            delete: operation('Categories', { operationId: 'deleteCategory', summary: 'Delete a category',
                description: 'Administrator only. Categories referenced by any blog, including a draft, cannot be deleted.', byId: true,
                status: 204, forbidden: adminOnly, notFound: categoryMissing, conflict: 'A blog references this category.' })
        },
        '/blogs': {
            get: operation('Blogs', { operationId: 'listBlogs', summary: 'List visible blogs',
                description: blogVisibility + ' Visibility also applies to pagination totals.', result: 'Blog', list: true, parameters: [
                    ...collectionParams(['title', 'createdAt', 'updatedAt'], 'Matches title or content.'),
                    query('categoryId', schemaRef('ObjectId'), 'Filter by category.'),
                    query('isPublish', booleanQuery, 'Filter by publication state. Send true or false.')
                ] }),
            post: operation('Blogs', { operationId: 'createBlog', summary: 'Create a blog',
                description: 'Authenticated User or Admin. The caller becomes the author. Likes and visitor count start at zero.',
                body: 'CreateBlog', status: 201, result: 'Blog', notFound: categoryMissing })
        },
        '/blogs/{id}': {
            get: operation('Blogs', { operationId: 'getBlog', summary: 'Read a visible blog',
                description: blogVisibility, byId: true, result: 'Blog', notFound: blogMissing }),
            patch: operation('Blogs', { operationId: 'updateBlog', summary: 'Update a blog',
                description: blogVisibility + ' ' + blogOwnership, byId: true, body: 'UpdateBlog', result: 'Blog',
                forbidden: 'Cannot edit another author’s published blog.', notFound: blogMissing + ' A new category may also be missing.' }),
            delete: operation('Blogs', { operationId: 'deleteBlog', summary: 'Delete a blog',
                description: blogVisibility + ' ' + blogOwnership, byId: true,
                status: 204, forbidden: 'Cannot delete another author’s published blog.', notFound: blogMissing, conflict: 'A comment references this blog.' })
        },
        '/comments': {
            get: operation('Comments', { operationId: 'listComments', summary: 'List visible comments',
                description: commentVisibility + ' Visibility also applies to pagination totals. A hidden or missing blog filter gives an empty page.',
                result: 'Comment', list: true, parameters: [
                    ...collectionParams(['createdAt', 'updatedAt'], 'Matches comment text.'),
                    query('blogId', schemaRef('ObjectId'), 'Filter by parent blog.')
                ] }),
            post: operation('Comments', { operationId: 'createComment', summary: 'Create a comment',
                description: commentVisibility + ' The caller becomes the author. The parent must be visible to the caller.',
                body: 'CreateComment', status: 201, result: 'Comment', notFound: blogMissing })
        },
        '/comments/{id}': {
            get: operation('Comments', { operationId: 'getComment', summary: 'Read a visible comment',
                description: commentVisibility, byId: true, result: 'Comment', notFound: commentMissing }),
            patch: operation('Comments', { operationId: 'updateComment', summary: 'Edit comment text',
                description: commentVisibility + ' ' + commentOwnership, byId: true, body: 'UpdateComment', result: 'Comment',
                forbidden: 'Cannot edit another author’s comment on a visible blog.', notFound: commentMissing }),
            delete: operation('Comments', { operationId: 'deleteComment', summary: 'Delete a comment',
                description: commentVisibility + ' ' + commentOwnership, byId: true, status: 204,
                forbidden: 'Cannot delete another author’s comment on a visible blog.', notFound: commentMissing })
        }
    },
    components: { schemas, securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } } }
};
