import mongoose from "mongoose";
import { env } from "../config/env.js";
import { logger } from "../logger/logger.js";

export const dbConnection = async (): Promise<void> => {
    await mongoose.connect(env.MONGODB_URI);
    logger.info('Database connected');
};

export const dbDisconnection = (): Promise<void> => mongoose.disconnect();

export async function assertTransactionTopology(): Promise<void> {
    const database = mongoose.connection.db;
    if (!database) {
        throw new Error('Database connection is unavailable');
    }
    const topology = await database.admin().command({ hello: 1 });
    if (typeof topology.setName !== 'string' && topology.msg !== 'isdbgrid') {
        throw new Error('MongoDB transactions require a replica set or sharded cluster');
    }
    // Comment reads require snapshot aggregation and the concise $lookup syntax from MongoDB 5.0.
    if (typeof topology.maxWireVersion !== 'number' || topology.maxWireVersion < 13) {
        throw new Error('MongoDB 5.0 or later is required');
    }
}
