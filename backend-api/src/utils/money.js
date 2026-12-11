/**
 * Exact integer-paisa financial arithmetic utilities for INR (1 INR = 100 paisa).
 * Avoids IEEE-754 floating-point precision errors.
 */

const ROUNDING_POLICIES = ['NONE', 'FLOOR', 'CEIL', 'HALF_UP'];

/**
 * Convert a numeric or string INR amount to integer paisa.
 * @param {number|string} amount
 * @returns {number}
 */
function toPaisa(amount) {
  const num = typeof amount === 'string' ? Number(amount.trim()) : Number(amount);
  if (!Number.isFinite(num)) {
    throw new Error(`Invalid monetary amount: ${amount}`);
  }
  return Math.round(num * 100);
}

/**
 * Convert integer paisa back to fixed-2 decimal string/number.
 * @param {number} paisa
 * @returns {string}
 */
function paisaToDecimalString(paisa) {
  const sign = paisa < 0 ? '-' : '';
  const abs = Math.abs(Math.round(paisa));
  const rupees = Math.floor(abs / 100);
  const rem = String(abs % 100).padStart(2, '0');
  return `${sign}${rupees}.${rem}`;
}

function paisaToNumber(paisa) {
  return Number(paisaToDecimalString(paisa));
}

/**
 * Calculate reward points in INR from purchaseAmount and loyaltyPercentage,
 * applying the shop's configured rounding policy.
 *
 * @param {number|string} purchaseAmount
 * @param {number|string} loyaltyPercentage
 * @param {'NONE'|'FLOOR'|'CEIL'|'HALF_UP'} roundingPolicy
 * @returns {string} Fixed-2 decimal string (e.g. "5.00")
 */
function calculateRewardPoints(purchaseAmount, loyaltyPercentage, roundingPolicy = 'HALF_UP') {
  if (!ROUNDING_POLICIES.includes(roundingPolicy)) {
    throw new Error(`Unsupported rounding policy: ${roundingPolicy}`);
  }

  const purchasePaisa = toPaisa(purchaseAmount);
  const pctBasisPoints = Math.round(Number(loyaltyPercentage) * 100); // 5.00% -> 500 bps

  if (purchasePaisa < 0 || pctBasisPoints < 0) {
    throw new Error('Amount and percentage must be non-negative');
  }

  // Exact reward in 1/10,000th of a rupee: purchasePaisa * pctBasisPoints / 10000
  // In paisa (1/100th of a rupee): (purchasePaisa * pctBasisPoints) / 10000
  const numerator = purchasePaisa * pctBasisPoints;

  if (roundingPolicy === 'NONE') {
    // Round to nearest paisa (2 decimal places)
    const paisa = Math.round(numerator / 10000);
    return paisaToDecimalString(paisa);
  }

  // Integer-rupee rounding policies:
  // 1 rupee = 100 paisa = 1,000,000 units of numerator (since 100 * 10000 = 1,000,000)
  const ONE_RUPEE_NUMERATOR = 1_000_000;
  let rupees = 0;

  if (roundingPolicy === 'FLOOR') {
    rupees = Math.floor(numerator / ONE_RUPEE_NUMERATOR);
  } else if (roundingPolicy === 'CEIL') {
    rupees = Math.ceil(numerator / ONE_RUPEE_NUMERATOR);
  } else if (roundingPolicy === 'HALF_UP') {
    rupees = Math.floor((numerator + ONE_RUPEE_NUMERATOR / 2) / ONE_RUPEE_NUMERATOR);
  }

  return paisaToDecimalString(rupees * 100);
}

/**
 * Format an INR amount using Indian numbering convention (e.g. ₹1,25,000.00).
 * @param {number|string} amount
 * @returns {string}
 */
function formatINR(amount) {
  const num = Number(amount);
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(num) ? num : 0);
}

module.exports = {
  ROUNDING_POLICIES,
  toPaisa,
  paisaToDecimalString,
  paisaToNumber,
  calculateRewardPoints,
  formatINR,
};
