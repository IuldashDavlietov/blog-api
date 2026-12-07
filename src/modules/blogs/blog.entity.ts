import { ValidationError } from '../../shared/error/app.errors.js';
import type { Role } from '../users/user.entity.js';

export const BLOG_TITLE_MAX = 200;
export const BLOG_CONTENT_MAX = 10_000;
export const BLOG_IMAGE_MAX = 2048;
export const OBJECT_ID_PATTERN = /^[a-f0-9]{24}$/;

export type BlogActor = { id: string; role: Role };

export type BlogFields = {
    title: string;
    content: string;
    categoryId: string;
    image?: string | null | undefined;
    isPublish: boolean;
};

export type BlogPatch = { [Field in keyof BlogFields]?: BlogFields[Field] | undefined };
export type BlogChanges = Partial<Required<BlogFields>>;
export type BlogState = BlogFields & {
    id: string;
    userId: string;
    likes: number;
    countOfVisitors: number;
};

export function isHttpImageUrl(value: string): boolean {
    if (!/^https?:\/\//i.test(value) || /\s/.test(value) || !URL.canParse(value)) {
        return false;
    }
    const url = new URL(value);
    return !url.username && !url.password;
}

function normalizeText(value: string, label: string, maxLength: number): string {
    if (typeof value !== 'string') {
        throw new ValidationError(label + ' must be a string');
    }
    const text = value.trim();
    if (!text || text.length > maxLength) {
        throw new ValidationError(label + ' length is invalid');
    }
    return text;
}

export class Blog {
    private readonly state: BlogState;

    public constructor(state: BlogState) {
        if (!OBJECT_ID_PATTERN.test(state.id) || !OBJECT_ID_PATTERN.test(state.userId)) {
            throw new ValidationError('Invalid Blog or author ID');
        }
        this.state = { ...state, ...Blog.prepareChanges(state) };
    }

    public static prepareChanges(patch: BlogPatch): BlogChanges {
        const changes: BlogChanges = {};
        if (patch.title !== undefined) {
            changes.title = normalizeText(patch.title, 'Title', BLOG_TITLE_MAX);
        }
        if (patch.content !== undefined) {
            changes.content = normalizeText(patch.content, 'Content', BLOG_CONTENT_MAX);
        }
        if (patch.categoryId !== undefined) {
            if (!OBJECT_ID_PATTERN.test(patch.categoryId)) {
                throw new ValidationError('Invalid category ID');
            }
            changes.categoryId = patch.categoryId;
        }
        if (patch.image !== undefined) {
            const image = patch.image === null ? null : normalizeText(patch.image, 'Image', BLOG_IMAGE_MAX);
            if (image !== null && !isHttpImageUrl(image)) {
                throw new ValidationError('Image must be an HTTP(S) URL without credentials');
            }
            changes.image = image;
        }
        if (patch.isPublish !== undefined) {
            if (typeof patch.isPublish !== 'boolean') {
                throw new ValidationError('Invalid publication state');
            }
            changes.isPublish = patch.isPublish;
        }
        return changes;
    }

    public getState(): BlogState {
        return { ...this.state };
    }
}
