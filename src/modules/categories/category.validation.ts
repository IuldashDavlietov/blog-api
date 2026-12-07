import z from 'zod';
import { listQuerySchema } from '../../shared/validation/list-query.schema.js';
import { MAX_CATEGORY_NAME_LENGTH, normalizeCategoryName } from './category.entity.js';

export const categoryBodySchema = z.strictObject({
    name: z.string().transform(normalizeCategoryName).pipe(z.string().min(1).max(MAX_CATEGORY_NAME_LENGTH))
});

export const categoryListQuerySchema = listQuerySchema.extend({
    sortBy: z.enum(['name', 'createdAt', 'updatedAt']).default('createdAt')
});

export type CategoryListQuery = z.infer<typeof categoryListQuerySchema>;
