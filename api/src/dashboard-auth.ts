import type { FastifyReply, FastifyRequest } from "fastify";
import { db } from "./db.js";
import { hashToken, parseBearer } from "./security.js";

export type DashboardPrincipal = { tenantId: string };

export async function authenticateDashboard(
  request: FastifyRequest,
  reply: FastifyReply
): Promise<void> {
  const token = parseBearer(request.headers.authorization);
  if (!token) {
    await reply.code(401).send({ error: "unauthorized", message: "Dashboard sign-in is required." });
    return;
  }
  const result = await db.query<{ tenant_id: string }>(
    `SELECT tenant_id FROM dashboard_sessions
      WHERE token_hash = $1 AND revoked_at IS NULL AND expires_at > now()
      LIMIT 1`,
    [hashToken(token)]
  );
  const session = result.rows[0];
  if (!session) {
    await reply.code(401).send({ error: "unauthorized", message: "Dashboard session expired or revoked." });
    return;
  }
  request.dashboard = { tenantId: session.tenant_id };
}
