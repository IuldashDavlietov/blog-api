import z from 'zod';

export const listQuerySchema = z.strictObject({
    page: z.string()
        .regex(/^[1-9]\d*$/)
        .transform(Number)
        .pipe(z.number().int().min(1).max(10000))
        .default(1),
    limit: z.string()
        .regex(/^[1-9]\d*$/)
        .transform(Number)
        .pipe(z.number().int().min(1).max(100))
        .default(20),
    search: z.string().trim().min(1).max(100).optional(),
    order: z.enum(['asc', 'desc']).default('asc')
});