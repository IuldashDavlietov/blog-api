import z from "zod";

const envSchema = z.object({
    NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
    PORT: z.coerce.number().int().min(1, 'min limit').max(65535, 'max limit').default(8000),
    MONGODB_URI: z.string().trim().min(1, 'DATABASE_URL is required'),
    JWT_SECRET: z.string().regex(/^[a-f0-9]{64}$/i)
});

export const env = envSchema.parse(process.env)

