import type { FastifyReply, FastifyRequest } from "fastify";
import { db } from "./db.js";
import { hashToken, parseBearer } from "./security.js";

export async function authenticateDevice(
  request: FastifyRequest,
  reply: FastifyReply
): Promise<void> {
  const token = parseBearer(request.headers.authorization);
  if (!token) {
    await reply.code(401).send({ error: "unauthorized", message: "A valid device token is required." });
    return;
  }

  const result = await db.query<{
    device_id: string;
    tenant_id: string;
  }>(
    `SELECT d.id AS device_id, d.tenant_id
       FROM device_credentials c
       JOIN devices d ON d.id = c.device_id
      WHERE c.token_hash = $1
        AND c.revoked_at IS NULL
        AND d.status = 'active'
      LIMIT 1`,
    [hashToken(token)]
  );

  const credential = result.rows[0];
  if (!credential) {
    await reply.code(401).send({ error: "unauthorized", message: "Device credential is invalid or revoked." });
    return;
  }

  request.device = { deviceId: credential.device_id, tenantId: credential.tenant_id };
  await db.query("UPDATE devices SET last_seen_at = now() WHERE id = $1", [credential.device_id]);
}