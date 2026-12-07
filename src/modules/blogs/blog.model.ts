import mongoose from 'mongoose';
import { BLOG_CONTENT_MAX, BLOG_IMAGE_MAX, BLOG_TITLE_MAX } from './blog.entity.js';

const blogSchema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
    categoryId: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', required: true },
    title: { type: String, trim: true, required: true, maxlength: BLOG_TITLE_MAX },
    content: { type: String, trim: true, required: true, maxlength: BLOG_CONTENT_MAX },
    image: { type: String, maxlength: BLOG_IMAGE_MAX },
    isPublish: { type: Boolean, required: true, default: false },
    likes: { type: Number, required: true, default: 0, min: 0 },
    countOfVisitors: { type: Number, required: true, default: 0, min: 0 },
    referenceVersion: { type: Number, select: false }
}, { collection: 'blogs', timestamps: true, autoIndex: false });

blogSchema.index({ categoryId: 1, createdAt: 1, _id: 1 });
blogSchema.index({ userId: 1, createdAt: 1, _id: 1 });
blogSchema.index({ isPublish: 1, createdAt: 1, _id: 1 });
blogSchema.index({ createdAt: 1, _id: 1 });

export type BlogData = mongoose.InferSchemaType<typeof blogSchema>;
export default mongoose.model('Blog', blogSchema);
