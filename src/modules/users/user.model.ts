import mongoose from "mongoose";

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
        unique: true ,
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

    isStaff: {
        type: Boolean,
        default: false,
        required: true
    },

    isAdmin: {
        type: Boolean,
        default: false,
        required: true
    }

}, { collection: 'users', timestamps: true })

export default mongoose.model('User', userSchema)