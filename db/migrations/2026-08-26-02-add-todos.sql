CREATE TABLE IF NOT EXISTS todos (
  id SERIAL PRIMARY KEY,
  title TEXT NOT NULL,
  due_date DATE,
  completed BOOLEAN NOT NULL DEFAULT FALSE,
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  organization_id UUID NOT NULL REFERENCES organizations(id) DEFAULT 'de305d54-75b4-431b-adb2-eb6b9e546013',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_todos_org_created ON todos(organization_id, created_at DESC);

ALTER TABLE todos ENABLE ROW LEVEL SECURITY;
ALTER TABLE todos FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_policy ON todos;
CREATE POLICY tenant_isolation_policy ON todos
  FOR ALL
  USING (organization_id = COALESCE(NULLIF(current_setting('app.current_tenant', true), '')::UUID, 'de305d54-75b4-431b-adb2-eb6b9e546013'::UUID))
  WITH CHECK (organization_id = COALESCE(NULLIF(current_setting('app.current_tenant', true), '')::UUID, 'de305d54-75b4-431b-adb2-eb6b9e546013'::UUID));
