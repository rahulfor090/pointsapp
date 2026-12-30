const { z } = require('zod');

const indianMobileSchema = z
  .string()
  .trim()
  .regex(/^[6-9]\d{9}$/, 'Must be a valid 10-digit Indian mobile number');

const pinCodeSchema = z
  .string()
  .trim()
  .regex(/^\d{6}$/, 'PIN code must be 6 digits');

const securityPinSchema = z
  .string()
  .trim()
  .regex(/^\d{4,6}$/, 'Security PIN must be 4 to 6 digits');

const sendOtpSchema = z.object({
  mobileNumber: indianMobileSchema,
  countryCode: z.string().trim().default('+91'),
  purpose: z.enum(['REGISTER', 'LOGIN', 'SENSITIVE_ACTION']).default('LOGIN'),
});

const verifyOtpSchema = z.object({
  mobileNumber: indianMobileSchema,
  countryCode: z.string().trim().default('+91'),
  purpose: z.enum(['REGISTER', 'LOGIN', 'SENSITIVE_ACTION']).default('LOGIN'),
  otp: z.string().trim().regex(/^\d{6}$/, 'OTP must be 6 digits'),
});

const completeRegistrationSchema = z.object({
  ownerName: z.string().trim().min(2).max(120),
  shopName: z.string().trim().min(2).max(150),
  whatsappNumber: indianMobileSchema.optional(),
  email: z.string().trim().email().max(150).optional().or(z.literal('')),
  category: z.string().trim().min(2).max(80),
  addressLine: z.string().trim().min(5).max(255),
  village: z.string().trim().min(2).max(100),
  district: z.string().trim().min(2).max(100),
  state: z.string().trim().min(2).max(100),
  pinCode: pinCodeSchema,
  shopDescription: z.string().trim().max(1000).optional().or(z.literal('')),
});

const refreshTokenSchema = z.object({
  refreshToken: z.string().min(20),
});

const deleteAccountSchema = z.object({
  otp: z.string().trim().regex(/^\d{6}$/, 'OTP must be 6 digits').optional(),
  pin: securityPinSchema.optional(),
  reason: z.string().trim().max(255).optional(),
}).refine((data) => data.otp || data.pin, {
  message: 'Either OTP or Security PIN is required',
});

const pinLoginSchema = z.object({
  mobileNumber: indianMobileSchema,
  countryCode: z.string().trim().default('+91'),
  pin: securityPinSchema,
});

const pinRegisterSchema = completeRegistrationSchema.extend({
  mobileNumber: indianMobileSchema,
  countryCode: z.string().trim().default('+91'),
  pin: securityPinSchema,
});

const changePinSchema = z.object({
  currentPin: securityPinSchema,
  newPin: securityPinSchema,
});

const adminResetPinSchema = z.object({
  newPin: securityPinSchema,
  reason: z.string().trim().max(500).optional().default('Admin assisted PIN reset'),
});

const updateShopProfileSchema = z.object({
  ownerName: z.string().trim().min(2).max(120).optional(),
  shopName: z.string().trim().min(2).max(150).optional(),
  whatsappNumber: indianMobileSchema.optional(),
  email: z.string().trim().email().max(150).optional().or(z.literal('')),
  category: z.string().trim().min(2).max(80).optional(),
  addressLine: z.string().trim().min(5).max(255).optional(),
  village: z.string().trim().min(2).max(100).optional(),
  district: z.string().trim().min(2).max(100).optional(),
  state: z.string().trim().min(2).max(100).optional(),
  pinCode: pinCodeSchema.optional(),
  shopDescription: z.string().trim().max(1000).optional().or(z.literal('')),
});

const updateShopSettingsSchema = z.object({
  defaultLoyaltyPercentage: z.number().min(0).max(50).optional(),
  roundingPolicy: z.enum(['NONE', 'FLOOR', 'CEIL', 'HALF_UP']).optional(),
  minTransactionAmount: z.number().min(0).max(1000000).optional(),
  minRedemptionAmount: z.number().min(1).max(1000000).optional(),
  allowProductRedemption: z.boolean().optional(),
  allowDiscountRedemption: z.boolean().optional(),
  whatsappNotificationsEnabled: z.boolean().optional(),
  pointsExpiryDays: z.number().int().min(0).max(3650).optional(),
});

const createCustomerSchema = z.object({
  mobileNumber: indianMobileSchema,
  customerName: z.string().trim().max(120).optional().or(z.literal('')),
  notes: z.string().trim().max(500).optional().or(z.literal('')),
});

const createTransactionSchema = z.object({
  customerId: z.number().int().positive().optional(),
  mobileNumber: indianMobileSchema.optional(),
  customerName: z.string().trim().max(120).optional(),
  purchaseAmount: z.number().positive('Purchase amount must be greater than 0').max(10000000),
  loyaltyPercentage: z.number().min(0).max(50).optional(),
  notes: z.string().trim().max(500).optional().or(z.literal('')),
  transactionAt: z.string().datetime().optional(),
  idempotencyKey: z.string().trim().min(8).max(80),
}).refine((data) => data.customerId || data.mobileNumber, {
  message: 'Either customerId or mobileNumber is required',
});

const createRedemptionSchema = z.object({
  customerId: z.number().int().positive(),
  redemptionAmount: z.number().positive('Redemption amount must be greater than 0').max(10000000),
  redemptionType: z.enum(['CASH_DISCOUNT', 'FREE_PRODUCT', 'OTHER']),
  productName: z.string().trim().max(150).optional().or(z.literal('')),
  description: z.string().trim().max(255).optional().or(z.literal('')),
  notes: z.string().trim().max(500).optional().or(z.literal('')),
  idempotencyKey: z.string().trim().min(8).max(80),
});

const adminLoginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(6),
});

const adminActionReasonSchema = z.object({
  reason: z.string().trim().max(500).optional().default(''),
});

module.exports = {
  sendOtpSchema,
  verifyOtpSchema,
  completeRegistrationSchema,
  pinLoginSchema,
  pinRegisterSchema,
  changePinSchema,
  adminResetPinSchema,
  refreshTokenSchema,
  deleteAccountSchema,
  updateShopProfileSchema,
  updateShopSettingsSchema,
  createCustomerSchema,
  createTransactionSchema,
  createRedemptionSchema,
  adminLoginSchema,
  adminActionReasonSchema,
};
