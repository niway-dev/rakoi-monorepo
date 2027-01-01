import { Hono } from "hono";
import { cors } from "hono/cors";
import { OpenAPIHandler } from "@orpc/openapi/fetch";
import { auth } from "./lib/auth";
import { env } from "./env";
import { csrfProtection } from "./middleware/csrf";
import { appRouter } from "./router";
import { logError } from "./utils/log";
import { handleScheduled } from "./cron/billing-cron";
import { handleRecurringSchedule } from "./cron/recurring-cron";

const app = new Hono();

// CORS only needed for mobile apps — web requests come through
// the web Worker proxy via Service Bindings (same-origin, no CORS needed)
app.use(
  "*",
  cors({
    origin: ["exp://", "mobile://", "exp://*"],
    allowMethods: ["GET", "POST", "PUT", "DELETE", "OPTIONS", "PATCH"],
    allowHeaders: ["Content-Type", "Authorization", "Cookie"],
    credentials: true,
    maxAge: 86400,
  }),
);

// Global error handler — catches unexpected errors that bypass oRPC
app.onError((err, c) => {
  logError("api:unhandled", err, {
    path: c.req.path,
    method: c.req.method,
  });

  return c.json({ data: null, error: { message: "Internal server error" } }, 500);
});

// Global not-found handler
app.notFound((c) => {
  return c.json({ data: null, error: { message: "Not found" } }, 404);
});

// Better Auth handler
app.on(["GET", "POST"], "/api/auth/*", (c) => auth.handler(c.req.raw));

// Origin check. /api/auth/* is not covered: Better Auth checks origins itself.
app.use("/api/v1/*", csrfProtection(env.CORS_ORIGIN));

// Health endpoint
app.get("/api/v1/health", (c) =>
  c.json({ status: "healthy", timestamp: new Date().toISOString() }),
);

// oRPC OpenAPIHandler — REST-style URLs at /api/v1/*
const openAPIHandler = new OpenAPIHandler(appRouter);

app.all("/api/v1/*", async (c) => {
  const { matched, response } = await openAPIHandler.handle(c.req.raw, {
    prefix: "/api/v1",
    context: { headers: c.req.raw.headers },
  });

  if (matched) return response;
  return c.notFound();
});

export default {
  fetch: app.fetch.bind(app),
  async scheduled(_event: ScheduledEvent, _env: unknown, ctx: ExecutionContext) {
    ctx.waitUntil(handleScheduled());
    ctx.waitUntil(handleRecurringSchedule());
  },
};
