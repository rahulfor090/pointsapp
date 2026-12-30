-- Prince Points – Multi-Shopkeeper Loyalty & Rewards Platform
-- MySQL 8.0+ Normalized Multi-Tenant Schema
-- Monetary values use DECIMAL(12,2); percentages use DECIMAL(5,2)
-- Charset: utf8mb4 for full Unicode / Hindi & English support

CREATE DATABASE IF NOT EXISTS prince_points
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE prince_points;

-- ============================================================================
-- 1. USERS (Shopkeeper / Future Customer identities)
-- ============================================================================
CREATE TABLE IF NOT EXISTS users (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  mobile_number VARCHAR(15) NOT NULL,
  country_code VARCHAR(5) NOT NULL DEFAULT '+91',
  user_type ENUM('SHOPKEEPER', 'CUSTOMER') NOT NULL DEFAULT 'SHOPKEEPER',
  pin_hash VARCHAR(255) NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  last_login_at DATETIME NULL,
  deleted_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_users_mobile_type (country_code, mobile_number, user_type),
  INDEX idx_users_deleted_at (deleted_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 2. SHOPS (Tenant root entity)
-- ============================================================================
CREATE TABLE IF NOT EXISTS shops (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  owner_user_id BIGINT UNSIGNED NOT NULL,
  shop_code VARCHAR(24) NOT NULL,
  shop_name VARCHAR(150) NOT NULL,
  category VARCHAR(80) NOT NULL,
  account_status ENUM('PENDING', 'VERIFIED', 'REJECTED', 'SUSPENDED', 'DEACTIVATED') NOT NULL DEFAULT 'PENDING',
  verification_status ENUM('PENDING', 'APPROVED', 'REJECTED') NOT NULL DEFAULT 'PENDING',
  verified_at DATETIME NULL,
  deleted_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_shops_code (shop_code),
  INDEX idx_shops_owner (owner_user_id),
  INDEX idx_shops_status (account_status, verification_status),
  INDEX idx_shops_deleted_at (deleted_at),
  CONSTRAINT fk_shops_owner_user FOREIGN KEY (owner_user_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 3. SHOPKEEPER PROFILES
-- ============================================================================
CREATE TABLE IF NOT EXISTS shopkeeper_profiles (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  shop_id BIGINT UNSIGNED NOT NULL,
  owner_name VARCHAR(120) NOT NULL,
  mobile_number VARCHAR(15) NOT NULL,
  whatsapp_number VARCHAR(15) NOT NULL,
  email VARCHAR(150) NULL,
  address_line VARCHAR(255) NOT NULL,
  village VARCHAR(100) NOT NULL,
  district VARCHAR(100) NOT NULL,
  state VARCHAR(100) NOT NULL,
  pin_code VARCHAR(10) NOT NULL,
  shop_description TEXT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_shop_profile_shop (shop_id),
  INDEX idx_profile_location (state, district, village),
  INDEX idx_profile_mobile (mobile_number),
  CONSTRAINT fk_profile_shop FOREIGN KEY (shop_id) REFERENCES shops(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 4. ROLES, PERMISSIONS & ADMIN USERS (RBAC)
-- ============================================================================
CREATE TABLE IF NOT EXISTS roles (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(50) NOT NULL,
  description VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_roles_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS permissions (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(80) NOT NULL,
  description VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_permissions_code (code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS role_permissions (
  role_id BIGINT UNSIGNED NOT NULL,
  permission_id BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (role_id, permission_id),
  CONSTRAINT fk_rp_role FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE,
  CONSTRAINT fk_rp_permission FOREIGN KEY (permission_id) REFERENCES permissions(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS admin_users (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  role_id BIGINT UNSIGNED NOT NULL,
  full_name VARCHAR(120) NOT NULL,
  email VARCHAR(150) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  last_login_at DATETIME NULL,
  deleted_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_admin_email (email),
  INDEX idx_admin_role (role_id),
  CONSTRAINT fk_admin_role FOREIGN KEY (role_id) REFERENCES roles(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 5. SHOP VERIFICATIONS (Immutable verification workflow history)
-- ============================================================================
CREATE TABLE IF NOT EXISTS shop_verifications (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  shop_id BIGINT UNSIGNED NOT NULL,
  admin_id BIGINT UNSIGNED NOT NULL,
  action ENUM('APPROVE', 'REJECT', 'ACTIVATE', 'DEACTIVATE', 'SUSPEND') NOT NULL,
  previous_status VARCHAR(30) NOT NULL,
  new_status VARCHAR(30) NOT NULL,
  reason VARCHAR(500) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_sv_shop (shop_id, created_at),
  INDEX idx_sv_admin (admin_id),
  CONSTRAINT fk_sv_shop FOREIGN KEY (shop_id) REFERENCES shops(id),
  CONSTRAINT fk_sv_admin FOREIGN KEY (admin_id) REFERENCES admin_users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 6. CUSTOMERS (Global identity placeholder for future customer app)
-- ============================================================================
CREATE TABLE IF NOT EXISTS customers (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  mobile_number VARCHAR(15) NOT NULL,
  country_code VARCHAR(5) NOT NULL DEFAULT '+91',
  user_id BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_customers_mobile (country_code, mobile_number),
  INDEX idx_customers_user (user_id),
  CONSTRAINT fk_customers_user FOREIGN KEY (user_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 7. SHOP CUSTOMERS (Shop-scoped customer relationship — multi-tenant)
-- ============================================================================
CREATE TABLE IF NOT EXISTS shop_customers (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  shop_id BIGINT UNSIGNED NOT NULL,
  customer_id BIGINT UNSIGNED NOT NULL,
  mobile_number VARCHAR(15) NOT NULL,
  customer_name VARCHAR(120) NULL,
  notes VARCHAR(500) NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  deleted_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_shop_customer_mobile (shop_id, mobile_number),
  UNIQUE KEY uq_shop_customer_link (shop_id, customer_id),
  INDEX idx_sc_shop_name (shop_id, customer_name),
  INDEX idx_sc_shop_created (shop_id, created_at),
  CONSTRAINT fk_sc_shop FOREIGN KEY (shop_id) REFERENCES shops(id),
  CONSTRAINT fk_sc_customer FOREIGN KEY (customer_id) REFERENCES customers(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 8. SHOP SETTINGS (Per-shop loyalty configuration)
-- ============================================================================
CREATE TABLE IF NOT EXISTS shop_settings (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  shop_id BIGINT UNSIGNED NOT NULL,
  default_loyalty_percentage DECIMAL(5,2) NOT NULL DEFAULT 5.00,
  rounding_policy ENUM('NONE', 'FLOOR', 'CEIL', 'HALF_UP') NOT NULL DEFAULT 'HALF_UP',
  min_transaction_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  min_redemption_amount DECIMAL(12,2) NOT NULL DEFAULT 1.00,
  allow_product_redemption TINYINT(1) NOT NULL DEFAULT 1,
  allow_discount_redemption TINYINT(1) NOT NULL DEFAULT 1,
  whatsapp_notifications_enabled TINYINT(1) NOT NULL DEFAULT 0,
  points_expiry_days INT UNSIGNED NOT NULL DEFAULT 0,
  updated_by_user_id BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_shop_settings_shop (shop_id),
  CONSTRAINT fk_settings_shop FOREIGN KEY (shop_id) REFERENCES shops(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 9. TRANSACTIONS (Purchase transactions & earned points)
-- ============================================================================
CREATE TABLE IF NOT EXISTS transactions (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  shop_id BIGINT UNSIGNED NOT NULL,
  shop_customer_id BIGINT UNSIGNED NOT NULL,
  transaction_ref VARCHAR(40) NOT NULL,
  idempotency_key VARCHAR(80) NOT NULL,
  purchase_amount DECIMAL(12,2) NOT NULL,
  applied_loyalty_percentage DECIMAL(5,2) NOT NULL,
  points_earned DECIMAL(12,2) NOT NULL,
  rounding_policy_applied ENUM('NONE', 'FLOOR', 'CEIL', 'HALF_UP') NOT NULL DEFAULT 'HALF_UP',
  notes VARCHAR(500) NULL,
  transaction_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_by_user_id BIGINT UNSIGNED NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_tx_ref (transaction_ref),
  UNIQUE KEY uq_tx_shop_idempotency (shop_id, idempotency_key),
  INDEX idx_tx_shop_date (shop_id, transaction_at),
  INDEX idx_tx_shop_customer (shop_id, shop_customer_id, transaction_at),
  CONSTRAINT fk_tx_shop FOREIGN KEY (shop_id) REFERENCES shops(id),
  CONSTRAINT fk_tx_shop_customer FOREIGN KEY (shop_customer_id) REFERENCES shop_customers(id),
  CONSTRAINT fk_tx_created_by FOREIGN KEY (created_by_user_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 10. REDEMPTIONS (Reward redemptions)
-- ============================================================================
CREATE TABLE IF NOT EXISTS redemptions (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  shop_id BIGINT UNSIGNED NOT NULL,
  shop_customer_id BIGINT UNSIGNED NOT NULL,
  redemption_ref VARCHAR(40) NOT NULL,
  idempotency_key VARCHAR(80) NOT NULL,
  redemption_amount DECIMAL(12,2) NOT NULL,
  redemption_type ENUM('CASH_DISCOUNT', 'FREE_PRODUCT', 'OTHER') NOT NULL,
  product_name VARCHAR(150) NULL,
  description VARCHAR(255) NULL,
  notes VARCHAR(500) NULL,
  redeemed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_by_user_id BIGINT UNSIGNED NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_redemption_ref (redemption_ref),
  UNIQUE KEY uq_redemption_shop_idempotency (shop_id, idempotency_key),
  INDEX idx_redemption_shop_date (shop_id, redeemed_at),
  INDEX idx_redemption_shop_customer (shop_id, shop_customer_id, redeemed_at),
  CONSTRAINT fk_redemption_shop FOREIGN KEY (shop_id) REFERENCES shops(id),
  CONSTRAINT fk_redemption_shop_customer FOREIGN KEY (shop_customer_id) REFERENCES shop_customers(id),
  CONSTRAINT fk_redemption_created_by FOREIGN KEY (created_by_user_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 11. LOYALTY LEDGER (Append-only immutable financial ledger)
-- ============================================================================
CREATE TABLE IF NOT EXISTS loyalty_ledger (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  shop_id BIGINT UNSIGNED NOT NULL,
  shop_customer_id BIGINT UNSIGNED NOT NULL,
  transaction_id BIGINT UNSIGNED NULL,
  redemption_id BIGINT UNSIGNED NULL,
  entry_type ENUM('EARN', 'REDEEM', 'REVERSAL', 'ADJUSTMENT') NOT NULL,
  credit_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  debit_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  balance_after DECIMAL(12,2) NOT NULL,
  description VARCHAR(255) NOT NULL,
  created_by_user_id BIGINT UNSIGNED NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_ledger_shop_customer (shop_id, shop_customer_id, id),
  INDEX idx_ledger_tx (transaction_id),
  INDEX idx_ledger_redemption (redemption_id),
  CONSTRAINT fk_ledger_shop FOREIGN KEY (shop_id) REFERENCES shops(id),
  CONSTRAINT fk_ledger_shop_customer FOREIGN KEY (shop_customer_id) REFERENCES shop_customers(id),
  CONSTRAINT fk_ledger_tx FOREIGN KEY (transaction_id) REFERENCES transactions(id),
  CONSTRAINT fk_ledger_redemption FOREIGN KEY (redemption_id) REFERENCES redemptions(id),
  CONSTRAINT fk_ledger_created_by FOREIGN KEY (created_by_user_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 12. CUSTOMER LOYALTY BALANCES (Transactionally maintained materialization)
-- ============================================================================
CREATE TABLE IF NOT EXISTS customer_loyalty_balances (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  shop_id BIGINT UNSIGNED NOT NULL,
  shop_customer_id BIGINT UNSIGNED NOT NULL,
  total_purchases DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  total_earned DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  total_redeemed DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  available_balance DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  last_transaction_at DATETIME NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_balance_shop_customer (shop_id, shop_customer_id),
  INDEX idx_balance_shop (shop_id, available_balance),
  CONSTRAINT fk_balance_shop FOREIGN KEY (shop_id) REFERENCES shops(id),
  CONSTRAINT fk_balance_shop_customer FOREIGN KEY (shop_customer_id) REFERENCES shop_customers(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 13. OTP REQUESTS (Hashed OTPs, rate limiting, attempt limits)
-- ============================================================================
CREATE TABLE IF NOT EXISTS otp_requests (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  mobile_number VARCHAR(15) NOT NULL,
  country_code VARCHAR(5) NOT NULL DEFAULT '+91',
  purpose ENUM('REGISTER', 'LOGIN', 'SENSITIVE_ACTION') NOT NULL,
  otp_hash VARCHAR(255) NOT NULL,
  channel ENUM('WHATSAPP', 'SMS_FALLBACK') NOT NULL DEFAULT 'WHATSAPP',
  delivery_status ENUM('PENDING', 'SENT', 'FAILED') NOT NULL DEFAULT 'PENDING',
  attempts INT UNSIGNED NOT NULL DEFAULT 0,
  max_attempts INT UNSIGNED NOT NULL DEFAULT 5,
  expires_at DATETIME NOT NULL,
  verified_at DATETIME NULL,
  ip_address VARCHAR(45) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_otp_mobile_purpose (country_code, mobile_number, purpose, created_at),
  INDEX idx_otp_expires (expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 14. REFRESH TOKENS (JWT rotation & revocation)
-- ============================================================================
CREATE TABLE IF NOT EXISTS refresh_tokens (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  subject_type ENUM('USER', 'ADMIN') NOT NULL,
  subject_id BIGINT UNSIGNED NOT NULL,
  token_hash VARCHAR(255) NOT NULL,
  expires_at DATETIME NOT NULL,
  revoked_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_refresh_token_hash (token_hash),
  INDEX idx_rt_subject (subject_type, subject_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 15. AUDIT LOGS
-- ============================================================================
CREATE TABLE IF NOT EXISTS audit_logs (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  actor_type ENUM('SHOPKEEPER', 'ADMIN', 'SYSTEM') NOT NULL,
  actor_id BIGINT UNSIGNED NULL,
  shop_id BIGINT UNSIGNED NULL,
  action VARCHAR(100) NOT NULL,
  entity_type VARCHAR(60) NOT NULL,
  entity_id BIGINT UNSIGNED NULL,
  metadata JSON NULL,
  ip_address VARCHAR(45) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_audit_shop (shop_id, created_at),
  INDEX idx_audit_actor (actor_type, actor_id, created_at),
  INDEX idx_audit_action (action, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 16. NOTIFICATION LOGS (WhatsApp / Fallback delivery tracking)
-- ============================================================================
CREATE TABLE IF NOT EXISTS notification_logs (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  shop_id BIGINT UNSIGNED NULL,
  recipient_mobile VARCHAR(20) NOT NULL,
  channel ENUM('WHATSAPP', 'SMS_FALLBACK') NOT NULL,
  template_name VARCHAR(80) NOT NULL,
  payload JSON NULL,
  provider_message_id VARCHAR(120) NULL,
  status ENUM('QUEUED', 'SENT', 'FAILED', 'SKIPPED') NOT NULL DEFAULT 'QUEUED',
  error_message VARCHAR(500) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_notif_shop (shop_id, created_at),
  INDEX idx_notif_recipient (recipient_mobile, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
