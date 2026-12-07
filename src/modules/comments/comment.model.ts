import mongoose from 'mongoose';
import { COMMENT_MAX_LENGTH } from './comment.entity.js';

const commentSchema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
    blogId: { type: mongoose.Schema.Types.ObjectId, ref: 'Blog', required: true, immutable: true },
    comment: { type: String, trim: true, required: true, maxlength: COMMENT_MAX_LENGTH }
}, { collection: 'comments', timestamps: true, autoIndex: false });

commentSchema.index({ blogId: 1, createdAt: 1, _id: 1 });
commentSchema.index({ userId: 1 });
commentSchema.index({ createdAt: 1, _id: 1 });

export type CommentData = mongoose.InferSchemaType<typeof commentSchema>;
export default mongoose.model('Comment', commentSchema);
