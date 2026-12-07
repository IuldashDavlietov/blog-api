import type { Request, Response } from 'express';
import type { QueryLocals } from '../../middlewares/query.middleware.js';
import type { CategoryService } from './category.service.js';
import { categoryBodySchema } from './category.validation.js';
import type { CategoryListQuery } from './category.validation.js';

export class CategoryController {
    constructor(private readonly service: CategoryService) {}

    public getAll = async (_req: Request, res: Response<unknown, QueryLocals<CategoryListQuery>>): Promise<void> => {
        const query = res.locals.query;
        if (!query) {
            throw new Error('Query middleware is not configured');
        }
        const { items, pagination } = await this.service.getAll(query);
        res.status(200).json({ success: true, data: items, pagination });
    };

    public getById = async (req: Request<{ id: string }>, res: Response): Promise<void> => {
        const category = await this.service.getById(req.params.id);
        res.status(200).json({ success: true, data: category });
    };

    public create = async (req: Request, res: Response): Promise<void> => {
        const { name } = categoryBodySchema.parse(req.body);
        const category = await this.service.create(name);
        res.status(201).json({ success: true, data: category });
    };

    public updateName = async (req: Request<{ id: string }>, res: Response): Promise<void> => {
        const { name } = categoryBodySchema.parse(req.body);
        const category = await this.service.updateName(req.params.id, name);
        res.status(200).json({ success: true, data: category });
    };

    public delete = async (req: Request<{ id: string }>, res: Response): Promise<void> => {
        await this.service.delete(req.params.id);
        res.status(204).end();
    };
}
