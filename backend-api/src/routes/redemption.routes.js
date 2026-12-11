const express = require('express');
const redemptionService = require('../services/redemption.service');
const { validate } = require('../middleware/validate');
const { authenticateShopkeeper, requireVerifiedShop } = require('../middleware/auth');
const { createRedemptionSchema } = require('../validators/schemas');
const { sendSuccess } = require('../utils/response');

const router = express.Router();

router.use(authenticateShopkeeper, requireVerifiedShop);

router.post('/', validate(createRedemptionSchema), async (req, res, next) => {
  try {
    const result = await redemptionService.createRedemption({
      shopId: req.auth.shopId,
      userId: req.auth.userId,
      payload: req.body,
      ipAddress: req.ip,
    });
    const status = result.idempotentReplay ? 200 : 201;
    const msg = result.idempotentReplay ? 'Redemption already processed' : 'Points redeemed successfully';
    return sendSuccess(res, result, msg, status);
  } catch (err) {
    return next(err);
  }
});

router.get('/', async (req, res, next) => {
  try {
    const result = await redemptionService.listRedemptions(req.auth.shopId, req.query);
    return sendSuccess(res, result);
  } catch (err) {
    return next(err);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const redemption = await redemptionService.getRedemptionById(req.auth.shopId, Number(req.params.id));
    return sendSuccess(res, redemption);
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
