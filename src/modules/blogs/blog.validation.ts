import z from 'zod';
import { listQuerySchema } from '../../shared/validation/list-query.schema.js';
import { BLOG_CONTENT_MAX, BLOG_IMAGE_MAX, BLOG_TITLE_MAX, isHttpImageUrl, OBJECT_ID_PATTERN } from './blog.entity.js';

const categoryId = z.string().regex(OBJECT_ID_PATTERN);
const image = z.string().trim().min(1).max(BLOG_IMAGE_MAX).refine(
    isHttpImageUrl, 'Image must be an HTTP(S) URL without credentials'
);

export const createBlogSchema = z.strictObject({
    title: z.string().trim().min(1).max(BLOG_TITLE_MAX),
    content: z.string().trim().min(1).max(BLOG_CONTENT_MAX),
    categoryId,
    image: image.optional(),
    isPublish: z.boolean().default(false)
});

export const updateBlogSchema = createBlogSchema
    .extend({ image: image.nullable(), isPublish: z.boolean() })
    .partial()
    .refine(input => Object.keys(input).length > 0, 'At least one field is required');

export const blogListQuerySchema = listQuerySchema.extend({
    sortBy: z.enum(['title', 'createdAt', 'updatedAt']).default('createdAt'),
    categoryId: categoryId.optional(),
    isPublish: z.enum(['true', 'false']).transform(value => value === 'true').optional()
});

export type CreateBlogInput = z.infer<typeof createBlogSchema>;
export type BlogListQuery = z.infer<typeof blogListQuerySchema>;
