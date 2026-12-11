const rateLimit = require('express-rate-limit');
const { sendError } = require('../utils/response');

const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) =>
    sendError(res, 429, 'RATE_LIMITED', 'Too many requests, please try again later'),
});

const otpLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) =>
    sendError(res, 429, 'OTP_RATE_LIMITED', 'Too many OTP requests, please wait before trying again'),
});

module.exports = {
  globalLimiter,
  otpLimiter,
};
