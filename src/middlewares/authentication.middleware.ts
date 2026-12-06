import type { Request, Response, NextFunction } from "express";
import type { TokenService } from "../shared/security/token.js";
import type { IUserRepository } from "../modules/users/user.repository.js";
import type { Role } from "../modules/users/user.entity.js";

export type AuthLocals = {
    auth?: {
        id: string;
        role: Role;
    };
};

// Authenticates the user by verifying the JWT and checking account activity.
export function authenticate(tokenService: TokenService,userRepository: IUserRepository) {
    return async (req: Request, res: Response<unknown, AuthLocals>, next: NextFunction): Promise<void> => {
        const token = req.headers.authorization?.match(/^Bearer\s+(\S+)$/i)?.[1];
        if (!token) {
            res.set("WWW-Authenticate", "Bearer");
            res.status(401).json({
                success: false,
                message: "Unauthorized"
            });
            return;
        }
        let userId: string;
        try {
            userId = tokenService.verify(token);
        } catch {
            res.set("WWW-Authenticate", "Bearer");
            res.status(401).json({
                success: false,
                message: "Invalid or expired token"
            });
            return;
        }
        const user = await userRepository.findById(userId);
        if (!user || !user.getState().isActive) {
            res.set("WWW-Authenticate", "Bearer");
            res.status(401).json({
                success: false,
                message: "Unauthorized"
            });
            return;
        }
        res.locals.auth = {
            id: user.id,
            role: user.getState().role
        };
        next();
    };
}