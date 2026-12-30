import type { FastifyInstance } from "fastify";
import { authenticateDevice } from "../auth.js";
import { db } from "../db.js";

export async function configRoutes(app: FastifyInstance): Promise<void> {
  app.get("/v1/device/config", { preHandler: authenticateDevice }, async (request, reply) => {
    const result = await db.query<{ config: unknown; version: number; updated_at: string }>(
      "SELECT config, version, updated_at FROM device_configs WHERE device_id = $1",
      [request.device!.deviceId]
    );
    const row = result.rows[0];
    if (!row) return reply.code(404).send({ error: "not_found", message: "Device configuration was not found." });
    return { config: row.config, version: row.version, updated_at: row.updated_at };
  });
}