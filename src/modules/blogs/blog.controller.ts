import type { Request, Response } from 'express';
import type { AuthLocals } from '../../middlewares/authentication.middleware.js';
import type { QueryLocals } from '../../middlewares/query.middleware.js';
import { AuthenticationError } from '../../shared/error/app.errors.js';
import type { BlogService } from './blog.service.js';
import { createBlogSchema, updateBlogSchema } from './blog.validation.js';
import type { BlogListQuery } from './blog.validation.js';

export class BlogController {
    constructor(private readonly service: BlogService) {}

    private actor(locals: AuthLocals) {
        if (!locals.auth) {
            throw new AuthenticationError('Unauthorized');
        }
        return locals.auth;
    }

    public getAll = async (_req: Request, res: Response<unknown, QueryLocals<BlogListQuery>>): Promise<void> => {
        const query = res.locals.query;
        if (!query) {
            throw new Error('Query middleware is not configured');
        }
        const { items, pagination } = await this.service.getAll(query, this.actor(res.locals));
        res.status(200).json({ success: true, data: items, pagination });
    };

    public getById = async (req: Request<{ id: string }>, res: Response<unknown, AuthLocals>): Promise<void> => {
        const blog = await this.service.getById(req.params.id, this.actor(res.locals));
        res.status(200).json({ success: true, data: blog });
    };

    public create = async (req: Request, res: Response<unknown, AuthLocals>): Promise<void> => {
        const blog = await this.service.create(createBlogSchema.parse(req.body), this.actor(res.locals));
        res.status(201).json({ success: true, data: blog });
    };

    public update = async (req: Request<{ id: string }>, res: Response<unknown, AuthLocals>): Promise<void> => {
        const blog = await this.service.update(req.params.id, updateBlogSchema.parse(req.body), this.actor(res.locals));
        res.status(200).json({ success: true, data: blog });
    };

    public delete = async (req: Request<{ id: string }>, res: Response<unknown, AuthLocals>): Promise<void> => {
        await this.service.delete(req.params.id, this.actor(res.locals));
        res.status(204).end();
    };
}
