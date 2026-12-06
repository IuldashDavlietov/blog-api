import z from "zod";
import { ROLES } from "./user.entity.js";

export const registerUserSchema = z.strictObject({
    username: z.string().trim().min(1),
    password: z.string().max(128).regex(
        /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&]).{8,}$/,
        "Password needs 8+ characters with upper case, lower case, number and one of @$!%*?&"),
    email: z.email(),
    firstName: z.string().trim().min(1),
    lastName: z.string().trim().min(1),
});

export const loginUserSchema = registerUserSchema
    .pick({ username: true })
    .extend({ password: z.string().min(1) });

export const updateUserSchema = registerUserSchema
    .omit({ password: true })
    .partial();

export const changePasswordSchema = z.strictObject({
    currentPassword: z.string().min(1),
    newPassword: registerUserSchema.shape.password
});

export const changeRoleSchema = z.strictObject({
    role: z.enum(ROLES)
});

export const changeActivitySchema = z.strictObject({
    isActive: z.boolean()
});

export type RegisterUserInput = z.infer<typeof registerUserSchema>;
export type LoginUserInput = z.infer<typeof loginUserSchema>;
export type UpdateUserInput = z.infer<typeof updateUserSchema>;
export type ChangePasswordUserInput = z.infer<typeof changePasswordSchema>;
export type ChangeUserRoleInput = z.infer<typeof changeRoleSchema>;
export type ChangeUserActivityInput = z.infer<typeof changeActivitySchema>