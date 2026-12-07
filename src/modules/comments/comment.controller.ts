import type { Request, Response } from 'express';
import type { AuthLocals } from '../../middlewares/authentication.middleware.js';
import type { QueryLocals } from '../../middlewares/query.middleware.js';
import { AuthenticationError } from '../../shared/error/app.errors.js';
import type { CommentService } from './comment.service.js';
import { createCommentSchema, updateCommentSchema } from './comment.validation.js';
import type { CommentListQuery } from './comment.validation.js';

export class CommentController {
    constructor(private readonly service: CommentService) {}

    private actor(locals: AuthLocals) {
        if (!locals.auth) {
            throw new AuthenticationError('Unauthorized');
        }
        return locals.auth;
    }

    public getAll = async (_req: Request, res: Response<unknown, QueryLocals<CommentListQuery>>): Promise<void> => {
        const query = res.locals.query;
        if (!query) {
            throw new Error('Query middleware is not configured');
        }
        const { items, pagination } = await this.service.getAll(query, this.actor(res.locals));
        res.status(200).json({ success: true, data: items, pagination });
    };

    public getById = async (req: Request<{ id: string }>, res: Response<unknown, AuthLocals>): Promise<void> => {
        const comment = await this.service.getById(req.params.id, this.actor(res.locals));
        res.status(200).json({ success: true, data: comment });
    };

    public create = async (req: Request, res: Response<unknown, AuthLocals>): Promise<void> => {
        const comment = await this.service.create(createCommentSchema.parse(req.body), this.actor(res.locals));
        res.status(201).json({ success: true, data: comment });
    };

    public update = async (req: Request<{ id: string }>, res: Response<unknown, AuthLocals>): Promise<void> => {
        const input = updateCommentSchema.parse(req.body);
        const comment = await this.service.update(req.params.id, input.comment, this.actor(res.locals));
        res.status(200).json({ success: true, data: comment });
    };

    public delete = async (req: Request<{ id: string }>, res: Response<unknown, AuthLocals>): Promise<void> => {
        await this.service.delete(req.params.id, this.actor(res.locals));
        res.status(204).end();
    };
}
