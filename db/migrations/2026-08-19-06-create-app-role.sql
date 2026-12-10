-- Create a permanent non-superuser role to enforce RLS (since superusers bypass RLS by default)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'tms_app_role') THEN
    CREATE ROLE tms_app_role WITH LOGIN PASSWORD 'TmsAppPass123!';
  END IF;
END
$$;

-- Grant permissions to the role
GRANT USAGE ON SCHEMA public TO tms_app_role;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO tms_app_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO tms_app_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO tms_app_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO tms_app_role;
