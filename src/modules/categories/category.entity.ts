import { ValidationError } from '../../shared/error/app.errors.js';

export const MAX_CATEGORY_NAME_LENGTH = 100;

export function normalizeCategoryName(name: string): string {
    return name.trim().normalize('NFC');
}

export class Category {
    public readonly name: string;

    constructor(public readonly id: string, name: string) {
        if (typeof id !== 'string' || !id.trim()) {
            throw new ValidationError('Category ID is required');
        }
        if (typeof name !== 'string') {
            throw new ValidationError('Category name must be a string');
        }
        const normalized = normalizeCategoryName(name);
        if (!normalized || normalized.length > MAX_CATEGORY_NAME_LENGTH) {
            throw new ValidationError('Category name must have between 1 and 100 characters');
        }
        this.name = normalized;
    }

    public getState() {
        return { id: this.id, name: this.name };
    }
}
