const { describe, it, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const jwt = require('jsonwebtoken');

process.env.NODE_ENV = 'test';

const env = require('../../src/config/env');
const db = require('../../src/config/db');
const createApp = require('../../src/app');

const app = createApp();

function makeShopkeeperToken({ userId = 1, shopId = 10 } = {}) {
  return jwt.sign(
    { sub: userId, shopId, userType: 'SHOPKEEPER', tokenType: 'ACCESS' },
    env.jwt.accessSecret,
    { expiresIn: '15m' }
  );
}

describe('API Security, Validation & Multi-Tenant Guards', () => {
  const originalGetPool = db.getPool;

  after(() => {
    db.getPool = originalGetPool;
  });

  it('GET /health returns 200 OK', async () => {
    const res = await request(app).get('/health');
    assert.equal(res.status, 200);
    assert.equal(res.body.status, 'ok');
  });

  it('GET /api-docs.json serves valid OpenAPI 3.0 spec', async () => {
    const res = await request(app).get('/api-docs.json');
    assert.equal(res.status, 200);
    assert.equal(res.body.openapi, '3.0.3');
    assert.ok(res.body.info.title.includes('Prince Points'));
  });

  it('POST /api/v1/auth/send-otp rejects invalid Indian mobile number', async () => {
    const res = await request(app)
      .post('/api/v1/auth/send-otp')
      .send({ mobileNumber: '12345', purpose: 'LOGIN' });
    assert.equal(res.status, 400);
    assert.equal(res.body.success, false);
    assert.equal(res.body.error.code, 'VALIDATION_ERROR');
  });

  it('blocks unauthenticated access to protected shopkeeper endpoints', async () => {
    const res = await request(app).get('/api/v1/customers');
    assert.equal(res.status, 401);
  });

  it('blocks PENDING shopkeeper from accessing transactions or customers', async () => {
    // Mock pool returning a PENDING shop
    const pool = db.getPool();
    const origQuery = pool.query.bind(pool);
    pool.query = async () => [[{ id: 10, account_status: 'PENDING', verification_status: 'PENDING', deleted_at: null }]];

    try {
      const token = makeShopkeeperToken({ userId: 1, shopId: 10 });
      const res = await request(app)
        .post('/api/v1/transactions')
        .set('Authorization', `Bearer ${token}`)
        .send({
          mobileNumber: '9911000077',
          purchaseAmount: 100,
          idempotencyKey: 'idem-key-12345678',
        });

      assert.equal(res.status, 403);
      assert.equal(res.body.error.code, 'SHOP_STATUS_PENDING');
    } finally {
      pool.query = origQuery;
    }
  });

  it('POST /api/v1/auth/login-pin rejects invalid PIN format', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login-pin')
      .send({ mobileNumber: '9911000077', pin: '12' });
    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, 'VALIDATION_ERROR');
  });

  it('POST /api/v1/admin/auth/login is not blocked by shopkeeper auth middleware', async () => {
    const pool = db.getPool();
    const origQuery = pool.query.bind(pool);
    pool.query = async () => [[]];

    try {
      const res = await request(app)
        .post('/api/v1/admin/auth/login')
        .send({ email: 'admin@princepoints.local', password: 'wrongpassword' });
      assert.equal(res.status, 401);
      assert.equal(res.body.error.code, 'INVALID_ADMIN_CREDENTIALS');
    } finally {
      pool.query = origQuery;
    }
  });

  it('rejects redemption above available balance', async () => {
    const pool = db.getPool();
    const origQuery = pool.query.bind(pool);
    const origGetConn = pool.getConnection.bind(pool);

    // Shop is VERIFIED
    pool.query = async () => [[{ id: 10, account_status: 'VERIFIED', verification_status: 'APPROVED', deleted_at: null }]];

    // Mock transaction connection
    pool.getConnection = async () => ({
      beginTransaction: async () => {},
      commit: async () => {},
      rollback: async () => {},
      release: () => {},
      query: async (sql) => {
        if (sql.includes('FROM redemptions')) return [[]];
        if (sql.includes('FROM shop_settings')) {
          return [[{ min_redemption_amount: '1.00', allow_product_redemption: 1, allow_discount_redemption: 1 }]];
        }
        if (sql.includes('FROM shop_customers')) {
          return [[{ id: 55, mobile_number: '9911000077', customer_name: 'Rahul' }]];
        }
        if (sql.includes('FROM customer_loyalty_balances')) {
          return [[{ available_balance: '150.00', total_redeemed: '0.00' }]];
        }
        return [[]];
      },
    });

    try {
      const token = makeShopkeeperToken({ userId: 1, shopId: 10 });
      const res = await request(app)
        .post('/api/v1/redemptions')
        .set('Authorization', `Bearer ${token}`)
        .send({
          customerId: 55,
          redemptionAmount: 200, // Exceeds 150.00 available
          redemptionType: 'CASH_DISCOUNT',
          idempotencyKey: 'redeem-key-12345678',
        });

      assert.equal(res.status, 400);
      assert.equal(res.body.error.code, 'INSUFFICIENT_BALANCE');
    } finally {
      pool.query = origQuery;
      pool.getConnection = origGetConn;
    }
  });
});
