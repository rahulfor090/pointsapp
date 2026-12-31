const express = require('express');
const dashboardService = require('../services/dashboard.service');
const { authenticateShopkeeper, requireVerifiedShop } = require('../middleware/auth');
const { sendSuccess } = require('../utils/response');

const router = express.Router();

router.get('/dashboard/summary', authenticateShopkeeper, requireVerifiedShop, async (req, res, next) => {
  try {
    const summary = await dashboardService.getDashboardSummary(req.auth.shopId);
    return sendSuccess(res, summary);
  } catch (err) {
    return next(err);
  }
});

router.get('/dashboard/ai-insights', authenticateShopkeeper, requireVerifiedShop, async (req, res, next) => {
  try {
    const insights = await dashboardService.getAiInsights(req.auth.shopId);
    return sendSuccess(res, insights);
  } catch (err) {
    return next(err);
  }
});

router.get('/reports/sales', authenticateShopkeeper, requireVerifiedShop, async (req, res, next) => {
  try {
    const report = await dashboardService.getSalesReport(req.auth.shopId, req.query);
    return sendSuccess(res, report);
  } catch (err) {
    return next(err);
  }
});

router.get('/reports/customers', authenticateShopkeeper, requireVerifiedShop, async (req, res, next) => {
  try {
    const report = await dashboardService.getCustomerReport(req.auth.shopId, req.query);
    return sendSuccess(res, report);
  } catch (err) {
    return next(err);
  }
});

router.get('/reports/inactive-customers', authenticateShopkeeper, requireVerifiedShop, async (req, res, next) => {
  try {
    const report = await dashboardService.getInactiveCustomers(req.auth.shopId, req.query);
    return sendSuccess(res, report);
  } catch (err) {
    return next(err);
  }
});

router.get('/reports/export/csv', authenticateShopkeeper, requireVerifiedShop, async (req, res, next) => {
  try {
    const csv = await dashboardService.exportTransactionsCsv(req.auth.shopId, req.query);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="prince-points-transactions.csv"');
    return res.status(200).send(csv);
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
