import { Hono } from "hono";
import { db } from "@/db/index";
import { users } from "@/db/schema";
import { hash, compare } from "bcryptjs";
import { sign } from "hono/jwt";
import { eq } from "drizzle-orm";
import { zValidator } from "@hono/zod-validator";
import z from "zod";
import { HTTPException } from "hono/http-exception";

const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8, "Password must be at least 8 characters"),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string(),
});

const routes = new Hono()
  .post("/register", zValidator("json", registerSchema), async (c) => {
    const { email, password } = c.req.valid("json");
    const hashedPassword = await hash(password, 12);
    const userId = crypto.randomUUID();

    try {
      // Check if user already exists first
      const existingUser = await db.query.users.findFirst({
        where: eq(users.email, email),
      });

      if (existingUser) {
        return c.json({ error: "User already exists" }, 409);
      }

      await db.insert(users).values({
        id: userId,
        email,
        hashedPassword,
      });

      return c.json({ message: "User registered successfully" }, 201);
    } catch (error) {
      console.error("Registration error:", error);
      return c.json({ error: "Registration failed" }, 500);
    }
  })
  .post("/login", zValidator("json", loginSchema), async (c) => {
    const { email, password } = c.req.valid("json");

    try {
      const user = await db.query.users.findFirst({
        where: eq(users.email, email),
      });

      if (!user || !user.hashedPassword) {
        return c.json({ error: "Invalid credentials" }, 401);
      }

      const isPasswordValid = await compare(password, user.hashedPassword);
      if (!isPasswordValid) {
        return c.json({ error: "Invalid credentials" }, 401);
      }

      const payload = {
        sub: user.id,
        exp: Math.floor(Date.now() / 1000) + 60 * 60 * 24, // 24 hours
      };

      const secret = process.env.JWT_SECRET;
      if (!secret) {
        console.error("JWT_SECRET is not defined");
        throw new HTTPException(500, { message: "Internal server error" });
      }

      const token = await sign(payload, secret);
      return c.json({ token });
    } catch (error) {
      console.error("Login error:", error);

      if (error instanceof HTTPException) {
        return error.getResponse();
      }

      return c.json({ error: "Login failed" }, 500);
    }
  });

export default routes;
