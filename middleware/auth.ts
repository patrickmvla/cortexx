import { createMiddleware } from "hono/factory";
import { verify } from "hono/jwt";
import { HTTPException } from "hono/http-exception";

type Env = {
  Variables: {
    userId: string;
  };
};

interface JwtPayload {
  sub?: string;
  exp?: number;
}

export const authMiddleware = createMiddleware<Env>(async (c, next) => {
  const authHeader = c.req.header("Authorization");

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    throw new HTTPException(401, {
      message: "Authorization header is missing or invalid",
    });
  }

  const secret = process.env.JWT_SECRET;
  if (!secret) {
    console.error("FATAL: JWT_SECRET environment variable is not set.");
    throw new HTTPException(500, { message: "Internal Server Error" });
  }

  const token = authHeader.split(" ")[1];

  try {
    const payload = (await verify(token, secret, "HS256")) as JwtPayload;

    if (!payload.sub) {
      throw new HTTPException(401, {
        message: "Invalid token payload: subject missing",
      });
    }

    c.set("userId", payload.sub);
  } catch (error) {
    if (error instanceof HTTPException) {
      throw error;
    }

    throw new HTTPException(401, { message: "Invalid token" });
  }

  await next();
});
