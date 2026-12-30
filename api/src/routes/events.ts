import type { FastifyInstance } from "fastify";
import { authenticateDevice } from "../auth.js";
import { db } from "../db.js";
import type { EventInput } from "../types.js";

type EventsBody = { events: EventInput[] };

export async function eventRoutes(app: FastifyInstance): Promise<void> {
  app.post<{ Body: EventsBody }>("/v1/events/batch", {
    preHandler: authenticateDevice,
    config: { rateLimit: { max: 60, timeWindow: "1 minute" } },
    schema: {
      body: {
        type: "object",
        additionalProperties: false,
        required: ["events"],
        properties: {
          events: {
            type: "array",
            minItems: 1,
            maxItems: 100,
            items: {
              type: "object",
              additionalProperties: false,
              required: ["event_key", "source", "event_type", "severity", "occurred_at"],
              properties: {
                event_key: { type: "string", format: "uuid" },
                source: { type: "string", enum: ["notification_intelligence", "network_manager", "health_monitor"] },
                event_type: { type: "string", minLength: 1, maxLength: 100 },
                severity: { type: "string", enum: ["info", "warning", "critical"] },
                occurred_at: { type: "string", format: "date-time" },
                details: { type: "object", maxProperties: 30 }
              }
            }
          }
        }
      }
    }
  }, async (request, reply) => {
    const device = request.device!;
    const client = await db.connect();
    let accepted = 0;
    try {
      await client.query("BEGIN");
      for (const event of request.body.events) {
        const result = await client.query(
          `INSERT INTO device_events
             (device_id, event_key, source, event_type, severity, occurred_at, details)
           VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)
           ON CONFLICT (device_id, event_key) DO NOTHING`,
          [device.deviceId, event.event_key, event.source, event.event_type,
           event.severity, event.occurred_at, JSON.stringify(event.details ?? {})]
        );
        accepted += result.rowCount ?? 0;
      }
      await client.query("COMMIT");
      return reply.send({
        received: request.body.events.length,
        accepted,
        duplicates: request.body.events.length - accepted
      });
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  });
}