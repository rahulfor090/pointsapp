-- Seed Roles, Permissions, and Role-Permission Mappings
USE prince_points;

INSERT IGNORE INTO roles (id, name, description) VALUES
  (1, 'SUPER_ADMIN', 'Full platform access including admin management'),
  (2, 'ADMIN', 'Shopkeeper verification, account management, and platform reports'),
  (3, 'SUPPORT_STAFF', 'Read-only shopkeeper support and report viewing');

INSERT IGNORE INTO permissions (id, code, description) VALUES
  (1, 'dashboard:read', 'View platform dashboard metrics'),
  (2, 'shops:read', 'View shopkeepers and their customers'),
  (3, 'shops:verify', 'Approve or reject pending shopkeeper registrations'),
  (4, 'shops:manage', 'Activate, deactivate, or suspend shopkeeper accounts'),
  (5, 'reports:read', 'View platform-wide transactions, redemptions, and reports'),
  (6, 'audit:read', 'View platform audit logs'),
  (7, 'admins:manage', 'Create and manage admin users');

-- SUPER_ADMIN gets all permissions
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT 1, id FROM permissions;

-- ADMIN gets everything except admins:manage
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT 2, id FROM permissions WHERE code <> 'admins:manage';

-- SUPPORT_STAFF gets read-only permissions
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT 3, id FROM permissions WHERE code IN ('dashboard:read', 'shops:read', 'reports:read');
