-- Step 1: Insert permission with group_name
INSERT INTO permissions (code, label, group_name, description)
VALUES ('activity.view', 'View Activity Logs', 'Activity Logs', 'View the system-wide activity log timeline')
ON CONFLICT (code) DO NOTHING;

-- Step 2: Assign to admin role
INSERT INTO role_permissions (role_code, permission_code)
VALUES ('admin', 'activity.view')
ON CONFLICT (role_code, permission_code) DO NOTHING;

-- Step 3: Assign to dispatcher role
INSERT INTO role_permissions (role_code, permission_code)
VALUES ('dispatcher', 'activity.view')
ON CONFLICT (role_code, permission_code) DO NOTHING;
