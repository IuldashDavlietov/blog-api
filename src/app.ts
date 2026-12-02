import express from 'express';
import type { Express } from 'express';

export const app: Express = express();

app.use(express.json());


app.get('/health', (req, res) => {
    res.status(200).json({
        status: 'ok'
    })
})


