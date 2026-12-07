import type { Express } from 'express';
import type { Server } from 'node:http';
import type { ListenOptions } from 'node:net';

export function listen(app: Express, options: ListenOptions): Promise<Server> {
    return new Promise((resolve, reject) => {
        const server = app.listen(options, error => {
            if (error) {
                reject(error);
                return;
            }
            resolve(server);
        });
    });
}
