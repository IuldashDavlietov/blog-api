import z from 'zod';
import { listQuerySchema } from '../../shared/validation/list-query.schema.js';
import { COMMENT_MAX_LENGTH, COMMENT_OBJECT_ID_PATTERN, normalizeCommentText } from './comment.entity.js';

const blogId = z.string().regex(COMMENT_OBJECT_ID_PATTERN);
const comment = z.string().transform(normalizeCommentText).pipe(z.string().min(1).max(COMMENT_MAX_LENGTH));

export const createCommentSchema = z.strictObject({ blogId, comment });
export const updateCommentSchema = z.strictObject({ comment });

export const commentListQuerySchema = listQuerySchema.extend({
    blogId: blogId.optional(),
    sortBy: z.enum(['createdAt', 'updatedAt']).default('createdAt')
});

export type CreateCommentInput = z.infer<typeof createCommentSchema>;
export type CommentListQuery = z.infer<typeof commentListQuerySchema>;
