import { BLOG_CONTENT_MAX, BLOG_IMAGE_MAX, BLOG_TITLE_MAX } from '../modules/blogs/blog.entity.js';
import { MAX_CATEGORY_NAME_LENGTH } from '../modules/categories/category.entity.js';
import { COMMENT_MAX_LENGTH } from '../modules/comments/comment.entity.js';
import { ROLES } from '../modules/users/user.entity.js';

type Schema = Record<string, unknown>;

export const schemaRef = (name: string) => ({ $ref: '#/components/schemas/' + name });
export const objectSchema = (properties: Record<string, Schema>, required = Object.keys(properties)) => ({
    type: 'object',
    additionalProperties: false,
    properties,
    ...(required.length ? { required } : {})
});

const string = { type: 'string' };
const boolean = { type: 'boolean' };
const trimmedText = { type: 'string', minLength: 1, description: 'Non-empty after trimming.' };
const email = { type: 'string', format: 'email' };
const role = { type: 'string', enum: ROLES };
const password = { type: 'string', minLength: 1, maxLength: 128, format: 'password', writeOnly: true };
const newPassword = {
    ...password, minLength: 8,
    pattern: '^(?=.*[a-z])(?=.*[A-Z])(?=.*\\d)(?=.*[@$!%*?&]).{8,}$',
    description: 'Requires an ASCII uppercase letter, lowercase letter, digit and one of @$!%*?&. Preserves whitespace.'
};
const timestamps = {
    createdAt: { type: 'string', format: 'date-time' },
    updatedAt: { type: 'string', format: 'date-time' }
};
const nonNegative = { type: 'integer', minimum: 0 };
const id = schemaRef('ObjectId');
const userProfile = { username: trimmedText, email, firstName: trimmedText, lastName: trimmedText };
const categoryName = {
    ...trimmedText, maxLength: MAX_CATEGORY_NAME_LENGTH,
    description: 'Trimmed and Unicode NFC-normalized. Case-insensitively unique, preserving display case.'
};
const image = {
    type: 'string', format: 'uri', maxLength: BLOG_IMAGE_MAX, pattern: '^[Hh][Tt][Tt][Pp][Ss]?://',
    description: 'Trimmed HTTP(S) URL. Embedded credentials and whitespace are rejected.'
};
const blogBody = {
    title: { ...trimmedText, maxLength: BLOG_TITLE_MAX },
    content: { ...trimmedText, maxLength: BLOG_CONTENT_MAX },
    categoryId: id,
    isPublish: boolean,
    image
};
const comment = {
    ...trimmedText, maxLength: COMMENT_MAX_LENGTH, description: 'Trimmed and Unicode NFC-normalized.'
};

export const schemas = {
    ObjectId: { type: 'string', pattern: '^[a-f0-9]{24}$', description: 'Lowercase MongoDB ObjectId in hexadecimal.' },
    Health: objectSchema({ status: { type: 'string', enum: ['ok'] } }),
    User: objectSchema({ id, ...userProfile, isActive: boolean, role }),
    LoginResult: objectSchema({
        user: schemaRef('User'), accessToken: { type: 'string', description: 'JWT access token. Expires in 15 minutes.' }
    }),
    Category: objectSchema({ id, name: categoryName, ...timestamps }),
    Blog: objectSchema({
        id, userId: id, ...blogBody, likes: nonNegative, countOfVisitors: nonNegative, ...timestamps
    }, ['id', 'userId', 'title', 'content', 'categoryId', 'isPublish', 'likes', 'countOfVisitors', 'createdAt', 'updatedAt']),
    Comment: objectSchema({ id, userId: id, blogId: id, comment, ...timestamps }),
    Pagination: objectSchema({ page: { type: 'integer', minimum: 1, maximum: 10000 },
        limit: { type: 'integer', minimum: 1, maximum: 100 }, total: nonNegative, totalPages: nonNegative }),
    Error: objectSchema({ success: { type: 'boolean', enum: [false] }, message: string }),
    ValidationError: objectSchema({
        success: { type: 'boolean', enum: [false] },
        message: { type: 'string', enum: ['Validation failed'] },
        errors: { type: 'array', items: objectSchema({
            field: { type: 'string', description: 'Dot-separated field path. Empty for an issue at the input root.' },
            message: string
        }) }
    }),
    RegisterUser: objectSchema({ ...userProfile, password: newPassword }),
    Login: objectSchema({ username: trimmedText, password }),
    UpdateProfile: objectSchema(userProfile, []),
    ChangePassword: objectSchema({ currentPassword: password, newPassword }),
    ChangeRole: objectSchema({ role }),
    ChangeActivity: objectSchema({ isActive: boolean }),
    CategoryBody: objectSchema({ name: categoryName }),
    CreateBlog: objectSchema({ ...blogBody, isPublish: { ...boolean, default: false } }, ['title', 'content', 'categoryId']),
    UpdateBlog: { ...objectSchema({ ...blogBody, image: { ...image, nullable: true,
        description: image.description + ' Use null to remove the image.' } }, []), minProperties: 1 },
    CreateComment: objectSchema({ blogId: id, comment }),
    UpdateComment: objectSchema({ comment })
};
