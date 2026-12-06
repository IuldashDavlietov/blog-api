import jwt from 'jsonwebtoken'

export interface TokenService {
    sign(userId: string): string;
    verify(token: string): string;
}

export class JwtTokenService {
    constructor(
        private readonly secret: string
    ) { }
    public sign(userId: string): string {
        return jwt.sign(
            { sub: userId },
            this.secret,
            {
                algorithm: "HS256",
                expiresIn: 900
            }
        );
    }
    public verify(token: string): string {
        const payload = jwt.verify(token, this.secret, {
            algorithms: ["HS256"]
        });
        if (
            typeof payload === "string" ||
            typeof payload.sub !== "string" ||
            typeof payload.exp !== "number"
        ) {
            throw new Error("Invalid token payload");
        }

        return payload.sub;
    }
}


