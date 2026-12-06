import type { Request, Response } from "express";

// Handles requests to unknown routes.
export function notFoundHandler( req: Request,res: Response): void {
    res.status(404).json({
        success: false,
        message: 'Route not found'
    });
}