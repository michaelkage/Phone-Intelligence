import { randomBytes } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { db } from "../db.js";
import { config } from "../config.js";
import { hashToken, safeSecretEquals } from "../security.js";
import { authenticateDashboard } from "../dashboard-auth.js";

const DEFAULT_AUTOMATIONS = {
  notification_intelligence: false,
  network_manager: true,
  health_monitor: true
};

export async function dashboardRoutes(app: FastifyInstance): Promise<void> {
  app.post<{ Body: { password: string } }>("/v1/dashboard/session", {
    config: { rateLimit: { max: 5, timeWindow: "1 minute" } },
    schema: { body: { type: "object", additionalProperties: false, required: ["password"], properties: { password: { type: "string", minLength: 1, maxLength: 256 } } } }
  }, async (request, reply) => {
    if (!safeSecretEquals(request.body.password, config.dashboardPassword)) {
      return reply.code(401).send({ error: "unauthorized", message: "Dashboard password is incorrect." });
    }
    const client = await db.connect();
    let tenantId: string;
    try {
      await client.query("BEGIN");
      await client.query(`WITH created AS (
        INSERT INTO tenants (name)
        SELECT 'Personal devices'
        WHERE NOT EXISTS (SELECT 1 FROM dashboard_owner WHERE singleton = true)
        RETURNING id
      )
      INSERT INTO dashboard_owner (singleton, tenant_id)
      SELECT true, id FROM created ON CONFLICT (singleton) DO NOTHING`);
      const owner = await client.query<{ tenant_id: string }>("SELECT tenant_id FROM dashboard_owner WHERE singleton = true");
      tenantId = owner.rows[0]!.tenant_id;
      await client.query("COMMIT");
    } catch (error) { await client.query("ROLLBACK"); throw error; }
    finally { client.release(); }
    const token = randomBytes(32).toString("base64url");
    await db.query("INSERT INTO dashboard_sessions (tenant_id, token_hash, expires_at) VALUES ($1, $2, now() + interval '12 hours')", [tenantId, hashToken(token)]);
    return reply.send({ access_token: token, token_type: "Bearer", expires_in: 43200 });
  });

  app.delete("/v1/dashboard/session", { preHandler: authenticateDashboard }, async (request, reply) => {
    const token = request.headers.authorization!.slice(7).trim();
    await db.query("UPDATE dashboard_sessions SET revoked_at = now() WHERE token_hash = $1 AND revoked_at IS NULL", [hashToken(token)]);
    return reply.code(204).send();
  });

  app.post("/v1/dashboard/pairing-codes", {
    preHandler: authenticateDashboard, config: { rateLimit: { max: 10, timeWindow: "1 minute" } }
  }, async (request, reply) => {
    const code = randomBytes(9).toString("base64url").toUpperCase();
    await db.query("INSERT INTO device_pairing_codes (tenant_id, code_hash, expires_at) VALUES ($1, $2, now() + interval '5 minutes')", [request.dashboard!.tenantId, hashToken(code)]);
    return reply.code(201).send({ pairing_code: code, expires_in: 300, usage: "Use once on the device being paired." });
  });

  app.get("/v1/dashboard/devices", { preHandler: authenticateDashboard }, async request => {
    const result = await db.query(`
      SELECT d.id, d.display_name, d.platform, d.model, d.app_version, d.status,
             d.created_at, d.last_seen_at,
             CASE WHEN d.status <> 'active' THEN 'revoked' WHEN d.last_seen_at >= now() - interval '5 minutes' THEN 'online' WHEN d.last_seen_at IS NULL THEN 'never_seen' ELSE 'offline' END AS connection_state,
             COALESCE(dc.version, 1) AS config_version,
             COALESCE(dc.config, jsonb_build_object('automations', $2::jsonb)) AS config,
             COALESCE((
               SELECT jsonb_object_agg(s.source, s.last_event)
               FROM (
                 SELECT e.source, max(e.received_at) AS last_event
                 FROM device_events e WHERE e.device_id = d.id GROUP BY e.source
               ) s
             ), '{}'::jsonb) AS module_activity
        FROM devices d LEFT JOIN device_configs dc ON dc.device_id = d.id
       WHERE d.tenant_id = $1 ORDER BY d.created_at DESC
    `, [request.dashboard!.tenantId, JSON.stringify(DEFAULT_AUTOMATIONS)]);
    return { devices: result.rows };
  });

  app.get<{ Querystring: { limit?: number } }>("/v1/dashboard/events", {
    preHandler: authenticateDashboard,
    schema: { querystring: { type: "object", additionalProperties: false, properties: { limit: { type: "integer", minimum: 1, maximum: 100, default: 50 } } } }
  }, async request => {
    const limit = Math.min(Math.max(Number(request.query.limit ?? 50), 1), 100);
    const result = await db.query(`
      SELECT e.id, e.source, e.event_type, e.severity, e.occurred_at, e.received_at, e.details,
             d.id AS device_id, d.display_name
        FROM device_events e JOIN devices d ON d.id = e.device_id
       WHERE d.tenant_id = $1
       ORDER BY e.received_at DESC LIMIT $2
    `, [request.dashboard!.tenantId, limit]);
    return { events: result.rows };
  });

  app.put<{ Params: { deviceId: string }; Body: { expected_version: number; automations: { notification_intelligence: boolean; network_manager: boolean; health_monitor: boolean } } }>("/v1/dashboard/devices/:deviceId/config", {
    preHandler: authenticateDashboard,
    schema: {
      params: { type: "object", required: ["deviceId"], additionalProperties: false, properties: { deviceId: { type: "string", format: "uuid" } } },
      body: {
        type: "object", additionalProperties: false, required: ["expected_version", "automations"],
        properties: {
          expected_version: { type: "integer", minimum: 1 },
          automations: {
            type: "object", additionalProperties: false, required: ["notification_intelligence", "network_manager", "health_monitor"],
            properties: { notification_intelligence: { type: "boolean" }, network_manager: { type: "boolean" }, health_monitor: { type: "boolean" } }
          }
        }
      }
    }
  }, async (request, reply) => {
    const client = await db.connect();
    try {
      await client.query("BEGIN");
      const owned = await client.query("SELECT id FROM devices WHERE id = $1 AND tenant_id = $2 AND status = 'active' FOR UPDATE", [request.params.deviceId, request.dashboard!.tenantId]);
      if (!owned.rowCount) { await client.query("ROLLBACK"); return reply.code(404).send({ error: "not_found", message: "Device not found." }); }
      const current = await client.query<{ version: number }>("SELECT version FROM device_configs WHERE device_id = $1 FOR UPDATE", [request.params.deviceId]);
      const version = current.rows[0]?.version ?? 1;
      if (version !== request.body.expected_version) {
        await client.query("ROLLBACK");
        return reply.code(409).send({ error: "version_conflict", message: "Device configuration changed. Refresh before saving.", current_version: version });
      }
      const nextVersion = version + 1;
      const nextConfig = { automations: request.body.automations };
      await client.query(`INSERT INTO device_configs (device_id, config, version, updated_at)
        VALUES ($1, $2::jsonb, $3, now())
        ON CONFLICT (device_id) DO UPDATE SET config = EXCLUDED.config, version = EXCLUDED.version, updated_at = now()`,
        [request.params.deviceId, JSON.stringify(nextConfig), nextVersion]);
      await client.query("COMMIT");
      return { device_id: request.params.deviceId, config: nextConfig, version: nextVersion };
    } catch (error) { await client.query("ROLLBACK"); throw error; }
    finally { client.release(); }
  });
}
