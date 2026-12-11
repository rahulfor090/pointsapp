const express = require('express');
const authService = require('../services/auth.service');
const { validate } = require('../middleware/validate');
const { authenticateShopkeeper, authenticateRegistrationToken } = require('../middleware/auth');
const { otpLimiter } = require('../middleware/rateLimiter');
const {
  sendOtpSchema,
  verifyOtpSchema,
  completeRegistrationSchema,
  pinLoginSchema,
  pinRegisterSchema,
  changePinSchema,
  refreshTokenSchema,
  deleteAccountSchema,
} = require('../validators/schemas');
const { sendSuccess } = require('../utils/response');

const router = express.Router();

/**
 * @swagger
 * /auth/send-otp:
 *   post:
 *     summary: Send OTP to shopkeeper mobile via WhatsApp (with fallback)
 *     tags: [Auth]
 */
router.post('/send-otp', otpLimiter, validate(sendOtpSchema), async (req, res, next) => {
  try {
    const result = await authService.sendOtp({ ...req.body, ipAddress: req.ip });
    return sendSuccess(res, result, 'OTP sent successfully');
  } catch (err) {
    return next(err);
  }
});

/**
 * @swagger
 * /auth/verify-otp:
 *   post:
 *     summary: Verify 6-digit OTP and issue tokens or registrationToken
 *     tags: [Auth]
 */
router.post('/verify-otp', otpLimiter, validate(verifyOtpSchema), async (req, res, next) => {
  try {
    const result = await authService.verifyOtp({ ...req.body, ipAddress: req.ip });
    return sendSuccess(res, result, 'OTP verified');
  } catch (err) {
    return next(err);
  }
});

/**
 * @swagger
 * /auth/complete-registration:
 *   post:
 *     summary: Complete shopkeeper & shop registration (sets status to PENDING)
 *     tags: [Auth]
 *     security:
 *       - BearerAuth: []
 */
router.post(
  '/complete-registration',
  authenticateRegistrationToken,
  validate(completeRegistrationSchema),
  async (req, res, next) => {
    try {
      const result = await authService.completeRegistration({
        userId: req.registrationAuth.userId,
        mobileNumber: req.registrationAuth.mobileNumber,
        payload: req.body,
        ipAddress: req.ip,
      });
      return sendSuccess(res, result, 'Shop registration completed', 201);
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * @swagger
 * /auth/register-pin:
 *   post:
 *     summary: Register a new shopkeeper using mobile number + security PIN (zero OTP cost)
 *     tags: [Auth]
 */
router.post('/register-pin', otpLimiter, validate(pinRegisterSchema), async (req, res, next) => {
  try {
    const result = await authService.registerWithPin({
      payload: req.body,
      ipAddress: req.ip,
    });
    return sendSuccess(res, result, 'Shop registered successfully', 201);
  } catch (err) {
    return next(err);
  }
});

/**
 * @swagger
 * /auth/login-pin:
 *   post:
 *     summary: Login shopkeeper using mobile number + security PIN
 *     tags: [Auth]
 */
router.post('/login-pin', otpLimiter, validate(pinLoginSchema), async (req, res, next) => {
  try {
    const result = await authService.loginWithPin({
      ...req.body,
      ipAddress: req.ip,
    });
    return sendSuccess(res, result, 'Login successful');
  } catch (err) {
    return next(err);
  }
});

router.post('/change-pin', authenticateShopkeeper, validate(changePinSchema), async (req, res, next) => {
  try {
    const result = await authService.changePin({
      userId: req.auth.userId,
      currentPin: req.body.currentPin,
      newPin: req.body.newPin,
      ipAddress: req.ip,
    });
    return sendSuccess(res, result, 'Security PIN updated successfully');
  } catch (err) {
    return next(err);
  }
});

router.post('/refresh-token', validate(refreshTokenSchema), async (req, res, next) => {
  try {
    const tokens = await authService.refreshAccessToken(req.body.refreshToken);
    return sendSuccess(res, tokens, 'Token refreshed');
  } catch (err) {
    return next(err);
  }
});

router.post('/logout', authenticateShopkeeper, async (req, res, next) => {
  try {
    await authService.logout(req.auth.userId, req.body?.refreshToken);
    return sendSuccess(res, null, 'Logged out successfully');
  } catch (err) {
    return next(err);
  }
});

router.delete(
  '/account',
  authenticateShopkeeper,
  validate(deleteAccountSchema),
  async (req, res, next) => {
    try {
      const result = await authService.softDeleteAccount({
        userId: req.auth.userId,
        shopId: req.auth.shopId,
        otp: req.body.otp,
        pin: req.body.pin,
        reason: req.body.reason,
        ipAddress: req.ip,
      });
      return sendSuccess(res, result, 'Account deactivated and soft-deleted');
    } catch (err) {
      return next(err);
    }
  }
);

module.exports = router;
