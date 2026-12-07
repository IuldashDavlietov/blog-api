import type { RequestHandler } from 'express';

type RateLimitOptions = {
    windowMs: number;
    limit: number;
};

// Uses Express's client address so forwarded headers are ignored with the default proxy settings.
export function rateLimitByIp({ windowMs, limit }: RateLimitOptions): RequestHandler {
    const clients = new Map<string, { requests: number; expiresAt: number }>();
    const maxClients = 10_000;
    let nextCleanup = 0;

    return (req, res, next) => {
        const now = Date.now();
        if (now >= nextCleanup) {
            for (const [ip, client] of clients) {
                if (client.expiresAt <= now) {
                    clients.delete(ip);
                }
            }
            nextCleanup = now + Math.min(windowMs, 60_000);
        }

        const ip = req.ip ?? req.socket.remoteAddress ?? 'unknown';
        let client = clients.get(ip);
        if (client && client.expiresAt <= now) {
            clients.delete(ip);
            client = undefined;
        }
        if (!client && clients.size < maxClients) {
            client = { requests: 0, expiresAt: now + windowMs };
            clients.set(ip, client);
        }
        if (!client || client.requests >= limit) {
            const retryAfter = Math.ceil(((client?.expiresAt ?? nextCleanup) - now) / 1000);
            res.set('Retry-After', String(retryAfter));
            res.status(429).json({ success: false, message: 'Too many requests' });
            return;
        }

        client.requests += 1;
        next();
    };
}
