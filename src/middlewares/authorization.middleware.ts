import type { Request, Response, NextFunction } from "express";
import type { AuthLocals } from "./authentication.middleware.js";
import { hasPermission } from "../shared/config/permissions.js";
import type { Permission } from "../shared/config/permissions.js";


// Checks whether the user's role grants the required permission.
export function authorize(permission: Permission) {
    return (req: Request, res: Response<unknown, AuthLocals>, next: NextFunction): void => {
        const auth = res.locals.auth;
        if (!auth) {
            res.set("WWW-Authenticate", "Bearer");
            res.status(401).json({
                success: false,
                message: "Unauthorized"
            });
            return
        }
        if (!hasPermission(auth.role, permission)) {
            res.status(403).json({
                success: false,
                message: "Forbidden"
            });
            return
        }
        next()
    };
};

// Allows access to the account owner or an administrator if explicitly permitted.
export function requireUserAccess(allowAdmin: boolean = false) {
    return (req: Request<{ id: string }>, res: Response<unknown, AuthLocals>, next: NextFunction): void => {
        const auth = res.locals.auth
        if (!auth) {
            res.set("WWW-Authenticate", "Bearer");
            res.status(401).json({
                success: false,
                message: "Unauthorized"
            });
            return;
        }
        if (allowAdmin && auth.role === 'Admin') {
            next()
            return
        }
        if (auth.id !== req.params.id) {
            res.status(403).json({
                success: false,
                message: 'Forbidden'
            })
            return
        }
        next()
    };
};

// Restricts access to administrators only.
export function requireAdmin(req: Request, res: Response<unknown, AuthLocals>, next: NextFunction): void {
    const auth = res.locals.auth;
    if (!auth) {
        res.set("WWW-Authenticate", "Bearer");
        res.status(401).json({
            success: false,
            message: "Unauthorized"
        });
        return;
    }
    if (auth.role !== 'Admin') {
        res.status(403).json({
            success: false,
            message: "Forbidden"
        });
        return;
    }
    next()
}
