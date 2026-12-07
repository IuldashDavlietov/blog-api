import mongoose from "mongoose";
import { env } from "../config/env.js";
import { logger } from "../logger/logger.js";

export const dbConnection = async (): Promise<void> => {
    await mongoose.connect(env.MONGODB_URI);
    logger.info('Database connected');
};

export const dbDisconnection = (): Promise<void> => mongoose.disconnect();
