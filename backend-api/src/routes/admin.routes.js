const express = require('express');
const adminService = require('../services/admin.service');
const customerService = require('../services/customer.service');
const { validate } = require('../middleware/validate');
const { authenticateAdmin, requirePermission } = require('../middleware/auth');
const { adminLoginSchema, adminActionReasonSchema, adminResetPinSchema } = require('../validators/schemas');
const { sendSuccess } = require('../utils/response');

const router = express.Router();

router.post('/auth/login', validate(adminLoginSchema), async (req, res, next) => {
  try {
    const result = await adminService.adminLogin({ ...req.body, ipAddress: req.ip });
    return sendSuccess(res, result, 'Admin login successful');
  } catch (err) {
    return next(err);
  }
});

router.use(authenticateAdmin);

router.get('/dashboard', requirePermission('dashboard:read'), async (req, res, next) => {
  try {
    const data = await adminService.getPlatformDashboard();
    return sendSuccess(res, data);
  } catch (err) {
    return next(err);
  }
});

router.get('/shops', requirePermission('shops:read'), async (req, res, next) => {
  try {
    const data = await adminService.listShops(req.query);
    return sendSuccess(res, data);
  } catch (err) {
    return next(err);
  }
});

router.get('/shops/:id', requirePermission('shops:read'), async (req, res, next) => {
  try {
    const data = await adminService.getShopDetailsForAdmin(Number(req.params.id));
    return sendSuccess(res, data);
  } catch (err) {
    return next(err);
  }
});

router.get('/shops/:id/customers', requirePermission('shops:read'), async (req, res, next) => {
  try {
    const data = await customerService.listCustomers(Number(req.params.id), req.query);
    return sendSuccess(res, data);
  } catch (err) {
    return next(err);
  }
});

const statusActionMap = [
  { path: 'approve', action: 'APPROVE', perm: 'shops:verify', msg: 'Shopkeeper approved' },
  { path: 'reject', action: 'REJECT', perm: 'shops:verify', msg: 'Shopkeeper rejected' },
  { path: 'activate', action: 'ACTIVATE', perm: 'shops:manage', msg: 'Shopkeeper activated' },
  { path: 'deactivate', action: 'DEACTIVATE', perm: 'shops:manage', msg: 'Shopkeeper deactivated' },
  { path: 'suspend', action: 'SUSPEND', perm: 'shops:manage', msg: 'Shopkeeper suspended' },
];

for (const item of statusActionMap) {
  router.post(
    `/shops/:id/${item.path}`,
    requirePermission(item.perm),
    validate(adminActionReasonSchema),
    async (req, res, next) => {
      try {
        const result = await adminService.transitionShopStatus({
          shopId: Number(req.params.id),
          adminId: req.admin.id,
          action: item.action,
          reason: req.body.reason,
          ipAddress: req.ip,
        });
        return sendSuccess(res, result, item.msg);
      } catch (err) {
        return next(err);
      }
    }
  );
}

router.post(
  '/shops/:id/reset-pin',
  requirePermission('shops:manage'),
  validate(adminResetPinSchema),
  async (req, res, next) => {
    try {
      const result = await adminService.resetShopkeeperPin({
        shopId: Number(req.params.id),
        adminId: req.admin.id,
        newPin: req.body.newPin,
        reason: req.body.reason,
        ipAddress: req.ip,
      });
      return sendSuccess(res, result, 'Shopkeeper PIN reset successfully');
    } catch (err) {
      return next(err);
    }
  }
);

router.get('/transactions', requirePermission('reports:read'), async (req, res, next) => {
  try {
    const data = await adminService.listAdminTransactions(req.query);
    return sendSuccess(res, data);
  } catch (err) {
    return next(err);
  }
});

router.get('/redemptions', requirePermission('reports:read'), async (req, res, next) => {
  try {
    const data = await adminService.listAdminRedemptions(req.query);
    return sendSuccess(res, data);
  } catch (err) {
    return next(err);
  }
});

router.get('/reports', requirePermission('reports:read'), async (req, res, next) => {
  try {
    const data = await adminService.getPlatformReports(req.query);
    return sendSuccess(res, data);
  } catch (err) {
    return next(err);
  }
});

router.get('/audit-logs', requirePermission('audit:read'), async (req, res, next) => {
  try {
    const data = await adminService.listAuditLogs(req.query);
    return sendSuccess(res, data);
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
