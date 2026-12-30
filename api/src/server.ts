import Fastify from "fastify";
import rateLimit from "@fastify/rate-limit";
import { config } from "./config.js";
import { db } from "./db.js";
import { healthRoutes } from "./routes/health.js";
import { deviceRoutes } from "./routes/devices.js";
import { eventRoutes } from "./routes/events.js";
import { configRoutes } from "./routes/config.js";
import { dashboardRoutes } from "./routes/dashboard.js";

const app = Fastify({
  logger: { level: config.logLevel },
  bodyLimit: 256 * 1024,
  trustProxy: true
});

app.decorateRequest("device", null);
app.decorateRequest("dashboard", null);
await app.register(rateLimit, { global: false });

app.addHook("onRequest", async (_request, reply) => {
  reply.header("X-Content-Type-Options", "nosniff");
  reply.header("Referrer-Policy", "no-referrer");
  reply.header("Cache-Control", "no-store");
});

app.addHook("onSend", async (request, reply, payload) => {
  const origin = request.headers.origin;
  if (origin && config.corsOrigins.includes(origin)) {
    reply.header("Access-Control-Allow-Origin", origin);
    reply.header("Vary", "Origin");
    reply.header("Access-Control-Allow-Headers", "Authorization, Content-Type, X-Enrollment-Key");
    reply.header("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
  }
  return payload;
});

app.options("/*", async (request, reply) => {
  const origin = request.headers.origin;
  if (origin && config.corsOrigins.includes(origin)) {
    reply.header("Access-Control-Allow-Origin", origin);
    reply.header("Access-Control-Allow-Headers", "Authorization, Content-Type, X-Enrollment-Key");
    reply.header("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
  }
  return reply.code(204).send();
});

app.register(healthRoutes);
app.register(deviceRoutes);
app.register(eventRoutes);
app.register(configRoutes);
app.register(dashboardRoutes);

app.setErrorHandler((error, request, reply) => {
  request.log.error({ err: error }, "Request failed");
  if (
    typeof error === "object" &&
    error !== null &&
    "validation" in error &&
    error.validation
  ) {
    return reply.code(400).send({ error: "bad_request", message: "Request validation failed." });
  }
  return reply.code(500).send({ error: "internal_error", message: "An unexpected error occurred." });
});

const shutdown = async () => {
  await app.close();
  await db.end();
  process.exit(0);
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

try {
  await app.listen({ host: config.host, port: config.port });
} catch (error) {
  app.log.error(error);
  await db.end();
  process.exit(1);
}
