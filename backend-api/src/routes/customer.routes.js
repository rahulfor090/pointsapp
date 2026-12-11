const express = require('express');
const customerService = require('../services/customer.service');
const { validate } = require('../middleware/validate');
const { authenticateShopkeeper, requireVerifiedShop } = require('../middleware/auth');
const { createCustomerSchema } = require('../validators/schemas');
const { sendSuccess } = require('../utils/response');

const router = express.Router();

router.use(authenticateShopkeeper, requireVerifiedShop);

router.get('/', async (req, res, next) => {
  try {
    const data = await customerService.listCustomers(req.auth.shopId, req.query);
    return sendSuccess(res, data);
  } catch (err) {
    return next(err);
  }
});

router.post('/', validate(createCustomerSchema), async (req, res, next) => {
  try {
    const customer = await customerService.createCustomer(req.auth.shopId, req.body);
    return sendSuccess(res, customer, 'Customer added', 201);
  } catch (err) {
    return next(err);
  }
});

router.get('/search', async (req, res, next) => {
  try {
    const items = await customerService.searchCustomers(req.auth.shopId, req.query.q);
    return sendSuccess(res, items);
  } catch (err) {
    return next(err);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const customer = await customerService.getCustomerDetails(req.auth.shopId, Number(req.params.id));
    return sendSuccess(res, customer);
  } catch (err) {
    return next(err);
  }
});

router.get('/:id/transactions', async (req, res, next) => {
  try {
    const history = await customerService.getCustomerTransactions(
      req.auth.shopId,
      Number(req.params.id),
      req.query
    );
    return sendSuccess(res, history);
  } catch (err) {
    return next(err);
  }
});

router.get('/:id/balance', async (req, res, next) => {
  try {
    const balance = await customerService.getCustomerBalanceWithReconciliation(
      req.auth.shopId,
      Number(req.params.id)
    );
    return sendSuccess(res, balance);
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
