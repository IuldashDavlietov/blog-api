import type { Request, Response, NextFunction } from "express";
import { ZodError } from "zod";
import {NotFoundError,ConflictError,AuthenticationError,ForbiddenError, ValidationError} from "../shared/error/app.errors.js";
import { logger } from "../shared/logger/logger.js";

// Centralized application error handler.
export function errorHandler(error: unknown,req: Request,res: Response,next: NextFunction): void {
    if (res.headersSent) {
        next(error);
        return;
    }

    // Request validation errors
    if (error instanceof ZodError) {
        res.status(400).json({
            success: false,
            message: 'Validation failed',
            errors: error.issues.map(issue => ({
                field: issue.path.join('.'),
                message: issue.message
            }))
        });
        return;
    }

    // Application errors
    if (error instanceof ValidationError) {
        res.status(400).json({
            success: false,
            message: error.message
        });
        return;
    }
    if (error instanceof AuthenticationError) {
        res.set('WWW-Authenticate', 'Bearer');
        res.status(401).json({
            success: false,
            message: error.message
        });
        return;
    }
    if (error instanceof ForbiddenError) {
        res.status(403).json({
            success: false,
            message: error.message
        });
        return;
    }
    if (error instanceof NotFoundError) {
        res.status(404).json({
            success: false,
            message: error.message
        });
        return;
    }
    if (error instanceof ConflictError) {
        res.status(409).json({
            success: false,
            message: error.message
        });
        return;
    }

    // Infrastructure errors
    if (typeof error === 'object' && error !== null) {
        if ('code' in error && error.code === 11000) {
            res.status(409).json({
                success: false,
                message: 'Resource already exists'
            });
            return;
        }
        if ('type' in error && error.type === 'entity.parse.failed') {
            res.status(400).json({
                success: false,
                message: 'Invalid JSON body'
            });
            return;
        }
        if ('type' in error && error.type === 'entity.too.large') {
            res.status(413).json({
                success: false,
                message: 'Request body too large'
            });
            return;
        }
        if ('type' in error && (error.type === 'charset.unsupported' || error.type === 'encoding.unsupported')) {
            res.status(415).json({ success: false, message: 'Unsupported request body charset or encoding' });
            return;
        }
        // Includes invalid compressed bodies and malformed request framing from the parser.
        if ('status' in error && error.status === 400 && 'expose' in error && error.expose === true) {
            res.status(400).json({ success: false, message: 'Invalid request' });
            return;
        }
    }

    // Unexpected internal errors
    logger.error({
        errorType: error instanceof Error ? error.name : 'UnknownError'
    }, 'Unhandled application error');

    res.status(500).json({
        success: false,
        message: 'Internal server error'
    });
}
