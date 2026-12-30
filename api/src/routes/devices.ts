import type { FastifyInstance } from "fastify";
import { db } from "../db.js";
import { config } from "../config.js";
import { createDeviceToken, hashToken, safeSecretEquals } from "../security.js";

type EnrollBody = {
  tenant_name: string;
  installation_id: string;
  display_name?: string;
  platform?: "android";
  model?: string;
  app_version?: string;
};

export async function deviceRoutes(app: FastifyInstance): Promise<void> {
  app.post<{ Body: EnrollBody }>("/v1/devices/enroll", {
    config: { rateLimit: { max: 5, timeWindow: "1 minute" } },
    schema: {
      body: {
        type: "object",
        additionalProperties: false,
        required: ["tenant_name", "installation_id"],
        properties: {
          tenant_name: { type: "string", minLength: 1, maxLength: 80 },
          installation_id: { type: "string", format: "uuid" },
          display_name: { type: "string", minLength: 1, maxLength: 80 },
          platform: { type: "string", enum: ["android"] },
          model: { type: "string", maxLength: 120 },
          app_version: { type: "string", maxLength: 40 }
        }
      },
      headers: {
        type: "object",
        properties: { "x-enrollment-key": { type: "string" } }
      }
    }
  }, async (request, reply) => {
    if (!safeSecretEquals(request.headers["x-enrollment-key"] as string | undefined, config.enrollmentSecret)) {
      return reply.code(401).send({ error: "unauthorized", message: "Enrollment is not enabled for this request." });
    }

    const body = request.body;
    const client = await db.connect();
    try {
      await client.query("BEGIN");
      const tenant = await client.query<{ id: string }>(
        "INSERT INTO tenants (name) VALUES ($1) RETURNING id",
        [body.tenant_name.trim()]
      );
      const tenantId = tenant.rows[0]!.id;

      const device = await client.query<{ id: string }>(
        `INSERT INTO devices (tenant_id, installation_id, display_name, platform, model, app_version, status)
         VALUES ($1, $2, $3, $4, $5, $6, 'active')
         RETURNING id`,
        [tenantId, body.installation_id, body.display_name?.trim() || "Android device",
         body.platform ?? "android", body.model ?? null, body.app_version ?? null]
      );
      const deviceId = device.rows[0]!.id;
      const token = createDeviceToken();
      await client.query(
        "INSERT INTO device_credentials (device_id, token_hash) VALUES ($1, $2)",
        [deviceId, hashToken(token)]
      );
      await client.query(
        "INSERT INTO device_configs (device_id, config) VALUES ($1, $2::jsonb)",
        [deviceId, JSON.stringify({ automations: { notification_intelligence: false, network_manager: true, health_monitor: true } })]
      );
      await client.query("COMMIT");

      return reply.code(201).send({
        device_id: deviceId,
        tenant_id: tenantId,
        device_token: token,
        token_notice: "Copy this token now. It is shown only once.",
        config_version: 1
      });
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  });

  app.post<{ Body: {
    pairing_code: string;
    installation_id: string;
    display_name?: string;
    platform?: "android";
    model?: string;
    app_version?: string;
  } }>("/v1/devices/pair", {
    config: { rateLimit: { max: 8, timeWindow: "1 minute" } },
    schema: {
      body: {
        type: "object",
        additionalProperties: false,
        required: ["pairing_code", "installation_id"],
        properties: {
          pairing_code: { type: "string", minLength: 8, maxLength: 32 },
          installation_id: { type: "string", format: "uuid" },
          display_name: { type: "string", minLength: 1, maxLength: 80 },
          platform: { type: "string", enum: ["android"] },
          model: { type: "string", maxLength: 120 },
          app_version: { type: "string", maxLength: 40 }
        }
      }
    }
  }, async (request, reply) => {
    const body = request.body;
    const client = await db.connect();
    try {
      await client.query("BEGIN");
      const pairing = await client.query<{ tenant_id: string; id: string }>(
        `SELECT id, tenant_id FROM device_pairing_codes
          WHERE code_hash = $1 AND claimed_at IS NULL AND expires_at > now()
          FOR UPDATE`,
        [hashToken(body.pairing_code.trim().toUpperCase())]
      );
      const code = pairing.rows[0];
      if (!code) {
        await client.query("ROLLBACK");
        return reply.code(401).send({ error: "invalid_pairing_code", message: "Pairing code is invalid, expired or already used." });
      }
      await client.query("UPDATE device_pairing_codes SET claimed_at = now() WHERE id = $1", [code.id]);
      const device = await client.query<{ id: string }>(
        `INSERT INTO devices (tenant_id, installation_id, display_name, platform, model, app_version, status)
         VALUES ($1, $2, $3, $4, $5, $6, 'active') RETURNING id`,
        [code.tenant_id, body.installation_id, body.display_name?.trim() || "Android device",
         body.platform ?? "android", body.model ?? null, body.app_version ?? null]
      );
      const deviceId = device.rows[0]!.id;
      const token = createDeviceToken();
      await client.query(
        "INSERT INTO device_credentials (device_id, token_hash) VALUES ($1, $2)",
        [deviceId, hashToken(token)]
      );
      await client.query(
        "INSERT INTO device_configs (device_id, config) VALUES ($1, $2::jsonb)",
        [deviceId, JSON.stringify({ automations: { notification_intelligence: false, network_manager: true, health_monitor: true } })]
      );
      await client.query("COMMIT");
      return reply.code(201).send({
        device_id: deviceId,
        device_token: token,
        token_notice: "Store this token securely on the device. It is returned only once.",
        config_version: 1
      });
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  });
}
