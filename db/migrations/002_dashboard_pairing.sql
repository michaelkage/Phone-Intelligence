-- Dashboard sessions, owner tenant and one-time device pairing.
CREATE TABLE IF NOT EXISTS dashboard_owner (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton = true),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS dashboard_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz
);
CREATE INDEX IF NOT EXISTS idx_dashboard_sessions_active
  ON dashboard_sessions(token_hash, expires_at) WHERE revoked_at IS NULL;
CREATE TABLE IF NOT EXISTS device_pairing_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  code_hash text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  claimed_at timestamptz
);
CREATE INDEX IF NOT EXISTS idx_pairing_codes_active
  ON device_pairing_codes(code_hash, expires_at) WHERE claimed_at IS NULL;
