import type { Request, Response, NextFunction } from "express";

// Validates the MongoDB ObjectId format.
export function validateObjectId(req: Request, res: Response, next: NextFunction, id: string): void {
    if (!/^[a-f0-9]{24}$/.test(id)) {
        res.status(400).json({
            success: false,
            message: 'Invalid resource ID'
        });
        return
    }
    next()
};