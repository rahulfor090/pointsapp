const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { generateOtp, hashOtp, verifyOtpHash, generateReference } = require('../../src/utils/crypto');

describe('Crypto & OTP Security Utilities', () => {
  it('generates a 6-digit numeric OTP', () => {
    for (let i = 0; i < 20; i += 1) {
      const otp = generateOtp();
      assert.match(otp, /^\d{6}$/);
    }
  });

  it('hashes OTPs with HMAC and verifies in constant time without storing plaintext', () => {
    const otp = '482910';
    const hash = hashOtp('9911000077', 'LOGIN', otp);
    assert.notEqual(hash, otp);
    assert.equal(hash.length, 64);
    assert.equal(verifyOtpHash('9911000077', 'LOGIN', otp, hash), true);
    assert.equal(verifyOtpHash('9911000077', 'LOGIN', '000000', hash), false);
    assert.equal(verifyOtpHash('9911000078', 'LOGIN', otp, hash), false);
    assert.equal(verifyOtpHash('9911000077', 'REGISTER', otp, hash), false);
  });

  it('generates prefixed reference numbers', () => {
    const ref = generateReference('TXN');
    assert.match(ref, /^TXN-\d{8}-[A-F0-9]{8}$/);
  });
});
