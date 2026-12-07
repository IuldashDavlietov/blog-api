import type { UserService } from "./user.service.js";
import type { Request, Response } from "express";
import { loginUserSchema, registerUserSchema, updateUserSchema, changePasswordSchema, changeRoleSchema, changeActivitySchema } from "./user.validation.js";
import type { QueryLocals } from "../../middlewares/query.middleware.js";
import type { UserListQuery } from "./user.validation.js";

export class UserController {
    constructor(
        private readonly userService: UserService
    ) { }

    // Registration
    public register = async (req: Request, res: Response): Promise<void> => {
        const input = registerUserSchema.parse(req.body)
        const user = await this.userService.register(input)
        res.status(201).json({
            success: true,
            data: user
        });
    };

    // Authentication
    public login = async (req: Request, res: Response): Promise<void> => {
        const input = loginUserSchema.parse(req.body)
        const result = await this.userService.login(input)
        res.status(200).json({
            success: true,
            data: result
        });
    };

    // Get user by ID
    public getById = async (req: Request<{ id: string }>, res: Response): Promise<void> => {
        const id = req.params.id;
        const user = await this.userService.getById(id);
        res.status(200).json({
            success: true,
            data: user
        });
    };

  // Handles paginated user collection requests.
public getAll = async (req: Request,res: Response<unknown, QueryLocals<UserListQuery>>): Promise<void> => {
    const query = res.locals.query;
    if (!query) {
        throw new Error('Query middleware is not configured');
    }
    const result = await this.userService.getAll(query);
    res.status(200).json({
        success: true,
        data: result.items,
        pagination: result.pagination
    });
};

    // Update user profile
    public updateProfile = async (req: Request<{ id: string }>, res: Response): Promise<void> => {
        const id = req.params.id;
        const input = updateUserSchema.parse(req.body);
        const user = await this.userService.updateProfile(id, input);
        res.status(200).json({
            success: true,
            data: user
        });
    };

    // Create user by administrator
    public createUser = async (req: Request, res: Response): Promise<void> => {
        const input = registerUserSchema.parse(req.body);
        const user = await this.userService.createUser(input);
        res.status(201).json({
            success: true,
            data: user
        });
    };

    // Delete user
    public delete = async (req: Request<{ id: string }>, res: Response): Promise<void> => {
        const id = req.params.id;
        await this.userService.delete(id);
        res.status(204).end();
    };

    // Change password
    public changePassword = async (req: Request<{ id: string }>, res: Response): Promise<void> => {
        const id = req.params.id;
        const input = changePasswordSchema.parse(req.body);
        await this.userService.changePassword(id, input);
        res.status(204).end();
    };

    // Change user role
    public changeRole = async (req: Request<{ id: string }>, res: Response): Promise<void> => {
        const id = req.params.id;
        const input = changeRoleSchema.parse(req.body);
        const user = await this.userService.changeRole(id, input.role);
        res.status(200).json({
            success: true,
            data: user
        });
    };

    // Change account activity
    public changeActivity = async (req: Request<{ id: string }>, res: Response): Promise<void> => {
        const id = req.params.id;
        const input = changeActivitySchema.parse(req.body);
        const user = await this.userService.changeActivity(id, input.isActive);
        res.status(200).json({
            success: true,
            data: user
        });
    };
};