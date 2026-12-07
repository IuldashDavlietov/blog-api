import type { Request, Response, NextFunction } from "express";
import type { ZodType } from "zod";
import type { AuthLocals } from "./authentication.middleware.js";

export type QueryLocals<T> = AuthLocals & { query?: T }

// Validates and normalizes collection query parameters.
export function queryMiddleware<T>(schema: ZodType<T>) {
    return (req: Request, res: Response, next: NextFunction): void => {
        res.locals.query = schema.parse(req.query)
        next()
    }
};