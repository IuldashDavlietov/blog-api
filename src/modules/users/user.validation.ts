import z from "zod";
import { ROLES } from "./user.entity.js";
import { listQuerySchema } from "../../shared/validation/list-query.schema.js";

// Validates user registration data.
export const registerUserSchema = z.strictObject({
    username: z.string().trim().min(1),
    password: z.string().max(128).regex(
        /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&]).{8,}$/,
        "Password needs 8+ characters with upper case, lower case, number and one of @$!%*?&"),
    email: z.email(),
    firstName: z.string().trim().min(1),
    lastName: z.string().trim().min(1),
});

// Validates user login credentials.
export const loginUserSchema = registerUserSchema
    .pick({ username: true })
    .extend({ password: z.string().min(1) });

// Validates partial user profile updates.
export const updateUserSchema = registerUserSchema
    .omit({ password: true })
    .partial();

// Validates password change requests.
export const changePasswordSchema = z.strictObject({
    currentPassword: z.string().min(1),
    newPassword: registerUserSchema.shape.password
});

// Validates user role change requests.
export const changeRoleSchema = z.strictObject({
    role: z.enum(ROLES)
});

// Validates account activity change requests.
export const changeActivitySchema = z.strictObject({
    isActive: z.boolean()
});

// Validates user collection query parameters.
export const userListQuerySchema = listQuerySchema.extend({
    sortBy: z.enum(['username', 'email', 'firstName', 'lastName', 'createdAt', 'updatedAt']).default('createdAt'),
    role: z.enum(ROLES).optional(),
    isActive: z.enum(['true', 'false']).transform(value => value === 'true').optional()
});

// TypeScript types inferred from validation schemas.
export type RegisterUserInput = z.infer<typeof registerUserSchema>;
export type LoginUserInput = z.infer<typeof loginUserSchema>;
export type UpdateUserInput = z.infer<typeof updateUserSchema>;
export type ChangePasswordUserInput = z.infer<typeof changePasswordSchema>;
export type ChangeUserRoleInput = z.infer<typeof changeRoleSchema>;
export type ChangeUserActivityInput = z.infer<typeof changeActivitySchema>;
export type UserListQuery = z.infer<typeof userListQuerySchema>;