import { ValidationError } from '../../shared/error/app.errors.js';

export const COMMENT_MAX_LENGTH = 2000;
export const COMMENT_OBJECT_ID_PATTERN = /^[a-f0-9]{24}$/;

export function normalizeCommentText(text: string): string {
    return text.trim().normalize('NFC');
}

export class Comment {
    public readonly comment: string;

    constructor(public readonly id: string, public readonly userId: string, public readonly blogId: string, text: string) {
        if (![id, userId, blogId].every(value => typeof value === 'string' && COMMENT_OBJECT_ID_PATTERN.test(value))) {
            throw new ValidationError('Invalid comment, author or blog ID');
        }
        this.comment = Comment.prepareText(text);
    }

    public static prepareText(text: string): string {
        if (typeof text !== 'string') {
            throw new ValidationError('Comment must be a string');
        }
        const comment = normalizeCommentText(text);
        if (!comment || comment.length > COMMENT_MAX_LENGTH) {
            throw new ValidationError('Comment must have between 1 and 2000 characters');
        }
        return comment;
    }

    public getState() {
        return { id: this.id, userId: this.userId, blogId: this.blogId, comment: this.comment };
    }
}
