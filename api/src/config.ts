const required = (name: string): string => {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
};

const port = Number(process.env.PORT ?? 3000);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("PORT must be a valid TCP port");
}

export const config = {
  nodeEnv: process.env.NODE_ENV ?? "development",
  host: process.env.HOST ?? "0.0.0.0",
  port,
  databaseUrl: required("DATABASE_URL"),
  enrollmentSecret: required("ENROLLMENT_SECRET"),
  dashboardPassword: required("DASHBOARD_PASSWORD"),
  corsOrigins: (process.env.CORS_ORIGINS ?? "").split(",").map(v => v.trim()).filter(Boolean),
  logLevel: process.env.LOG_LEVEL ?? "info"
};
