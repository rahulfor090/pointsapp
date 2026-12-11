const express = require('express');
const txService = require('../services/transaction.service');
const { validate } = require('../middleware/validate');
const { authenticateShopkeeper, requireVerifiedShop } = require('../middleware/auth');
const { createTransactionSchema } = require('../validators/schemas');
const { sendSuccess } = require('../utils/response');

const router = express.Router();

router.use(authenticateShopkeeper, requireVerifiedShop);

/**
 * @swagger
 * /transactions:
 *   post:
 *     summary: Record a purchase transaction and credit loyalty points
 *     tags: [Transactions]
 *     security:
 *       - BearerAuth: []
 */
router.post('/', validate(createTransactionSchema), async (req, res, next) => {
  try {
    const result = await txService.createTransaction({
      shopId: req.auth.shopId,
      userId: req.auth.userId,
      payload: req.body,
      ipAddress: req.ip,
    });
    const status = result.idempotentReplay ? 200 : 201;
    const msg = result.idempotentReplay ? 'Transaction already processed' : 'Transaction recorded successfully';
    return sendSuccess(res, result, msg, status);
  } catch (err) {
    return next(err);
  }
});

router.get('/', async (req, res, next) => {
  try {
    const result = await txService.listTransactions(req.auth.shopId, req.query);
    return sendSuccess(res, result);
  } catch (err) {
    return next(err);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const tx = await txService.getTransactionById(req.auth.shopId, Number(req.params.id));
    return sendSuccess(res, tx);
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
