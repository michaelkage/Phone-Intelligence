import type { FastifyInstance } from "fastify";
import { db } from "../db.js";

export async function healthRoutes(app: FastifyInstance): Promise<void> {
  app.get("/health", async (_request, reply) => {
    try {
      await db.query("SELECT 1");
      return { status: "ok", database: "connected", service: "phone-intelligence-api" };
    } catch {
      return reply.code(503).send({ status: "degraded", database: "unavailable" });
    }
  });
}