import { randomBytes } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { db } from "../db.js";
import { config } from "../config.js";
import { hashToken, safeSecretEquals } from "../security.js";
import { authenticateDashboard } from "../dashboard-auth.js";

export async function dashboardRoutes(app: FastifyInstance): Promise<void> {
  app.post<{ Body: { password: string } }>("/v1/dashboard/session", {
    config: { rateLimit: { max: 5, timeWindow: "1 minute" } },
    schema: {
      body: {
        type: "object", additionalProperties: false, required: ["password"],
        properties: { password: { type: "string", minLength: 1, maxLength: 256 } }
      }
    }
  }, async (request, reply) => {
    if (!safeSecretEquals(request.body.password, config.dashboardPassword)) {
      return reply.code(401).send({ error: "unauthorized", message: "Dashboard password is incorrect." });
    }
    const client = await db.connect();
    let tenantId: string;
    try {
      await client.query("BEGIN");
      await client.query(
        `WITH created AS (
           INSERT INTO tenants (name)
           SELECT 'Personal devices'
           WHERE NOT EXISTS (SELECT 1 FROM dashboard_owner WHERE singleton = true)
           RETURNING id
         )
         INSERT INTO dashboard_owner (singleton, tenant_id)
         SELECT true, id FROM created
         ON CONFLICT (singleton) DO NOTHING`
      );
      const owner = await client.query<{ tenant_id: string }>(
        "SELECT tenant_id FROM dashboard_owner WHERE singleton = true"
      );
      tenantId = owner.rows[0]!.tenant_id;
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
    const token = randomBytes(32).toString("base64url");
    await db.query(
      "INSERT INTO dashboard_sessions (tenant_id, token_hash, expires_at) VALUES ($1, $2, now() + interval '12 hours')",
      [tenantId, hashToken(token)]
    );
    return reply.send({ access_token: token, token_type: "Bearer", expires_in: 43200 });
  });

  app.delete("/v1/dashboard/session", { preHandler: authenticateDashboard }, async (request, reply) => {
    const token = request.headers.authorization!.slice(7).trim();
    await db.query(
      "UPDATE dashboard_sessions SET revoked_at = now() WHERE token_hash = $1 AND revoked_at IS NULL",
      [hashToken(token)]
    );
    return reply.code(204).send();
  });

  app.post("/v1/dashboard/pairing-codes", {
    preHandler: authenticateDashboard,
    config: { rateLimit: { max: 10, timeWindow: "1 minute" } }
  }, async (request, reply) => {
    const code = randomBytes(9).toString("base64url").toUpperCase();
    await db.query(
      "INSERT INTO device_pairing_codes (tenant_id, code_hash, expires_at) VALUES ($1, $2, now() + interval '5 minutes')",
      [request.dashboard!.tenantId, hashToken(code)]
    );
    return reply.code(201).send({ pairing_code: code, expires_in: 300, usage: "Use once on the device being paired. Do not share or publish this code." });
  });
}
