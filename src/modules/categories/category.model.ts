import mongoose from 'mongoose';
import { MAX_CATEGORY_NAME_LENGTH } from './category.entity.js';

export const categoryNameCollation = { locale: 'en', strength: 2 } as const;

const categorySchema = new mongoose.Schema({
    name: { type: String, trim: true, required: true, maxlength: MAX_CATEGORY_NAME_LENGTH },
    referenceVersion: { type: Number, select: false }
}, { collection: 'categories', timestamps: true, autoIndex: false });

categorySchema.index({ name: 1 }, { unique: true, collation: categoryNameCollation });

export default mongoose.model('Category', categorySchema);
