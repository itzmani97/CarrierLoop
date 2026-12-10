-- Add follow-ups, category, priority, status, load linking and assignments to todos table
ALTER TABLE todos
  ADD COLUMN IF NOT EXISTS description TEXT,
  ADD COLUMN IF NOT EXISTS category VARCHAR(50) DEFAULT 'general',
  ADD COLUMN IF NOT EXISTS priority VARCHAR(20) DEFAULT 'medium',
  ADD COLUMN IF NOT EXISTS status VARCHAR(30) DEFAULT 'todo',
  ADD COLUMN IF NOT EXISTS follow_up_date DATE,
  ADD COLUMN IF NOT EXISTS contact_name VARCHAR(150),
  ADD COLUMN IF NOT EXISTS contact_phone VARCHAR(50),
  ADD COLUMN IF NOT EXISTS contact_email VARCHAR(150),
  ADD COLUMN IF NOT EXISTS load_id VARCHAR(50),
  ADD COLUMN IF NOT EXISTS assigned_to UUID REFERENCES users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_todos_status ON todos(organization_id, status);
CREATE INDEX IF NOT EXISTS idx_todos_category ON todos(organization_id, category);
CREATE INDEX IF NOT EXISTS idx_todos_follow_up_date ON todos(organization_id, follow_up_date);
CREATE INDEX IF NOT EXISTS idx_todos_assigned_to ON todos(organization_id, assigned_to);