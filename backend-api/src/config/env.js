const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: parseInt(process.env.PORT || '4000', 10),
  apiPrefix: process.env.API_PREFIX || '/api/v1',
  corsOrigins: (process.env.CORS_ORIGINS || 'http://localhost:5173,http://localhost:8081')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),

  db: {
    host: process.env.DB_HOST || '127.0.0.1',
    port: parseInt(process.env.DB_PORT || '3306', 10),
    database: process.env.DB_NAME || 'prince_points',
    user: process.env.DB_USER || 'prince_user',
    password: process.env.DB_PASSWORD || 'prince_password',
    connectionLimit: parseInt(process.env.DB_CONNECTION_LIMIT || '20', 10),
  },

  jwt: {
    accessSecret: process.env.JWT_ACCESS_SECRET || 'dev_access_secret_change_in_production_32c',
    refreshSecret: process.env.JWT_REFRESH_SECRET || 'dev_refresh_secret_change_in_production_32c',
    adminSecret: process.env.JWT_ADMIN_SECRET || 'dev_admin_secret_change_in_production_32c',
    accessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN || '15m',
    refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '30d',
    registrationExpiresIn: process.env.JWT_REGISTRATION_EXPIRES_IN || '30m',
  },

  otp: {
    expiryMinutes: parseInt(process.env.OTP_EXPIRY_MINUTES || '5', 10),
    resendCooldownSeconds: parseInt(process.env.OTP_RESEND_COOLDOWN_SECONDS || '60', 10),
    maxAttempts: parseInt(process.env.OTP_MAX_ATTEMPTS || '5', 10),
    hmacSecret: process.env.OTP_HMAC_SECRET || 'dev_otp_hmac_secret_change_in_production',
    fallbackMode: process.env.OTP_FALLBACK_MODE || 'DEV_LOG',
    smsFallbackWebhookUrl: process.env.SMS_FALLBACK_WEBHOOK_URL || '',
    smsFallbackApiKey: process.env.SMS_FALLBACK_API_KEY || '',
  },

  whatsapp: {
    enabled: process.env.WHATSAPP_ENABLED === 'true',
    customerAlertsEnabled: process.env.WHATSAPP_CUSTOMER_ALERTS_ENABLED === 'true',
    apiUrl: process.env.WHATSAPP_API_URL || 'https://graph.facebook.com/v20.0',
    phoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID || '',
    accessToken: process.env.WHATSAPP_ACCESS_TOKEN || '',
    otpTemplateName: process.env.WHATSAPP_OTP_TEMPLATE_NAME || 'prince_points_otp',
    templateLang: process.env.WHATSAPP_TEMPLATE_LANG || 'en',
  },

  seedAdmin: {
    name: process.env.SEED_SUPER_ADMIN_NAME || 'Prince Super Admin',
    email: process.env.SEED_SUPER_ADMIN_EMAIL || 'admin@princepoints.local',
    password: process.env.SEED_SUPER_ADMIN_PASSWORD || 'Admin@12345ChangeMe',
  },
};

module.exports = env;
