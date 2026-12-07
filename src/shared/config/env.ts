import z from "zod";

const envSchema = z.object({
    NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
    PORT: z.coerce.number().int().min(1, 'min limit').max(65535, 'max limit').default(8000),
    MONGODB_URI: z.string().trim().min(1, 'MONGODB_URI is required'),
    JWT_SECRET: z.string().regex(/^[a-f0-9]{64}$/i),
    CORS_ORIGINS: z.string().default('http://localhost:5173')
        .transform(value => value.split(',').map(origin => origin.trim()).filter(Boolean))
        .pipe(z.array(z.string().refine(origin =>
            /^https?:\/\//.test(origin) && URL.canParse(origin) && new URL(origin).origin === origin
        )))
});

const config = envSchema.safeParse(process.env);
if (!config.success) {
    const fields = new Set(config.error.issues.map(issue => String(issue.path[0])));
    throw new Error(`Invalid environment configuration: ${[...fields].join(', ')}`);
}
export const env = config.data;

