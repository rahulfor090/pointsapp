const express = require('express');
const shopService = require('../services/shop.service');
const { validate } = require('../middleware/validate');
const { authenticateShopkeeper, requireVerifiedShop } = require('../middleware/auth');
const { updateShopProfileSchema, updateShopSettingsSchema } = require('../validators/schemas');
const { sendSuccess } = require('../utils/response');

const router = express.Router();

router.use(authenticateShopkeeper);

router.get('/profile', async (req, res, next) => {
  try {
    const profile = await shopService.getShopProfile(req.auth.shopId);
    return sendSuccess(res, profile);
  } catch (err) {
    return next(err);
  }
});

router.put('/profile', validate(updateShopProfileSchema), async (req, res, next) => {
  try {
    const updated = await shopService.updateShopProfile(
      req.auth.shopId,
      req.auth.userId,
      req.body,
      req.ip
    );
    return sendSuccess(res, updated, 'Shop profile updated');
  } catch (err) {
    return next(err);
  }
});

router.get('/settings', requireVerifiedShop, async (req, res, next) => {
  try {
    const settings = await shopService.getShopSettings(req.auth.shopId);
    return sendSuccess(res, settings);
  } catch (err) {
    return next(err);
  }
});

router.put(
  '/settings',
  requireVerifiedShop,
  validate(updateShopSettingsSchema),
  async (req, res, next) => {
    try {
      const updated = await shopService.updateShopSettings(
        req.auth.shopId,
        req.auth.userId,
        req.body,
        req.ip
      );
      return sendSuccess(res, updated, 'Loyalty settings updated');
    } catch (err) {
      return next(err);
    }
  }
);

module.exports = router;
