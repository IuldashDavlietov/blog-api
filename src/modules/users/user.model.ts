import mongoose from "mongoose";
import { ROLES } from "./user.entity.js";

const userSchema = new mongoose.Schema({
    username: {
        type: String,
        trim: true,
        required: true,
        unique: true
    },

    passwordHash: {
        type: String,
        required: true,
        select: false
    },

    email: {
        type: String,
        trim: true,
        required: true,
        unique: true,
        lowercase: true
    },

    firstName: {
        type: String,
        required: true,
        trim: true
    },

    lastName: {
        type: String,
        required: true,
        trim: true
    },

    isActive: {
        type: Boolean,
        required: true,
        default: true
    },

    role: {
        type: String,
        enum: ROLES,
        default: 'User',
        required: true
    }
}, { collection: 'users', timestamps: true, autoIndex: false });

export type UserData = mongoose.InferSchemaType<typeof userSchema>
export default mongoose.model('User', userSchema)
