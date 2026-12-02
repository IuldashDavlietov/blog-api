import pino from "pino";
import { env } from "../config/env.js";
export const logger = pino(
    env.NODE_ENV === 'development' ? {
        transport: {
            target: 'pino-pretty',
            options: {
                colorize: true,
                translateTime: 'SYS:HH:MM:ss',
                ignore: 'pid,hostname'
            }
        }
    } : {}
)