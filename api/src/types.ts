import type { FastifyRequest } from "fastify";

export type DevicePrincipal = { deviceId: string; tenantId: string };
export type DashboardPrincipal = { tenantId: string };

declare module "fastify" {
  interface FastifyRequest {
    device: DevicePrincipal | null;
    dashboard: DashboardPrincipal | null;
  }
}

export type EventInput = {
  event_key: string;
  source: "notification_intelligence" | "network_manager" | "health_monitor";
  event_type: string;
  severity: "info" | "warning" | "critical";
  occurred_at: string;
  details?: Record<string, unknown>;
};

export type DeviceRequest = FastifyRequest;
