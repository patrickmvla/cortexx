import { Hono } from "hono";
import { cors } from "hono/cors";
import { handle } from "hono/vercel";
import auth from "./auth";
import documents from "./documents";
import query from "./query";
import validate from "./validate";

// Add this line for better performance on Vercel
export const runtime = "nodejs";

const apiRoutes = new Hono()
  .route("/auth", auth)
  .route("/query", query)
  .route("/documents", documents)
  .route("/validate", validate);

export type AppType = typeof apiRoutes;

const app = new Hono();

app.use(
  "*",
  cors({
    origin: ["http://localhost:3000"],
    allowMethods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allowHeaders: ["Content-Type", "Authorization"],
  })
);

app.get("/health", (c) => c.json({ status: "ok" }));

app.route("/api", apiRoutes);

// ✅ CORRECT: Export a handler for each HTTP method
// Next.js will now correctly route all requests to your Hono app.
export const GET = handle(app);
export const POST = handle(app);
export const PUT = handle(app);
export const PATCH = handle(app);
export const DELETE = handle(app);
export const OPTIONS = handle(app); // Also good to include for CORS pre-flight requests