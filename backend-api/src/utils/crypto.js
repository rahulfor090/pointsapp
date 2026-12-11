const crypto = require('crypto');
const env = require('../config/env');

/**
 * Generate a cryptographically random 6-digit numeric OTP.
 */
function generateOtp() {
  const num = crypto.randomInt(100000, 1000000);
  return String(num);
}

/**
 * Hash an OTP using HMAC-SHA256 so plain OTPs are never stored in the database.
 * @param {string} mobileNumber
 * @param {string} purpose
 * @param {string} otp
 */
function hashOtp(mobileNumber, purpose, otp) {
  return crypto
    .createHmac('sha256', env.otp.hmacSecret)
    .update(`${mobileNumber}:${purpose}:${otp}`)
    .digest('hex');
}

/**
 * Constant-time comparison of OTP hashes.
 */
function verifyOtpHash(mobileNumber, purpose, otp, expectedHash) {
  const computed = hashOtp(mobileNumber, purpose, otp);
  const a = Buffer.from(computed, 'hex');
  const b = Buffer.from(expectedHash, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function generateReference(prefix) {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const randPart = crypto.randomBytes(4).toString('hex').toUpperCase();
  return `${prefix}-${datePart}-${randPart}`;
}

module.exports = {
  generateOtp,
  hashOtp,
  verifyOtpHash,
  hashToken,
  generateReference,
};
