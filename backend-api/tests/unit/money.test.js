const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const {
  calculateRewardPoints,
  toPaisa,
  paisaToDecimalString,
  formatINR,
} = require('../../src/utils/money');

describe('Financial & Loyalty Calculation Engine (money.js)', () => {
  it('calculates exact prompt examples accurately', () => {
    assert.equal(calculateRewardPoints(100, 5, 'HALF_UP'), '5.00');
    assert.equal(calculateRewardPoints(500, 5, 'HALF_UP'), '25.00');
    assert.equal(calculateRewardPoints(1000, 5, 'HALF_UP'), '50.00');
    assert.equal(calculateRewardPoints(2000, 3, 'HALF_UP'), '60.00');
  });

  it('handles fractional amounts and all rounding policies', () => {
    // 150 * 5% = 7.50
    assert.equal(calculateRewardPoints(150, 5, 'NONE'), '7.50');
    assert.equal(calculateRewardPoints(150, 5, 'FLOOR'), '7.00');
    assert.equal(calculateRewardPoints(150, 5, 'CEIL'), '8.00');
    assert.equal(calculateRewardPoints(150, 5, 'HALF_UP'), '8.00');

    // 145 * 5% = 7.25
    assert.equal(calculateRewardPoints(145, 5, 'NONE'), '7.25');
    assert.equal(calculateRewardPoints(145, 5, 'FLOOR'), '7.00');
    assert.equal(calculateRewardPoints(145, 5, 'CEIL'), '8.00');
    assert.equal(calculateRewardPoints(145, 5, 'HALF_UP'), '7.00');
  });

  it('avoids IEEE-754 floating-point drift on decimal paisa', () => {
    // 19.99 + 0.01 in JS float can drift if not using integer paisa
    const total = toPaisa('19.99') + toPaisa('0.01');
    assert.equal(paisaToDecimalString(total), '20.00');
  });

  it('formats INR with Indian numbering convention', () => {
    const formatted = formatINR(125000);
    assert.ok(formatted.includes('1,25,000.00'));
    assert.ok(formatted.includes('₹'));
  });
});
