import mongoose from "mongoose";
import { env } from "../config/env.js";
import { logger } from "../logger/logger.js";

export const dbConnection = async (): Promise<void> => {
    try {
        await mongoose.connect(env.MONGODB_URI)
        logger.info('* DB Connected *')
    } catch (err: unknown) {
        logger.error({ err }, "Database connection failed");
        throw err
    }
};