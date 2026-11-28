const mongoose = require('mongoose');

const MAX_AMOUNT = 1000000000; // ₹1,000,000,000 reasonable max limit

/**
 * Centralized round-to-2-decimals helper used on every write (Addendum 6)
 */
function roundTo2Decimals(num) {
  if (num === null || num === undefined || typeof num !== 'number' || !Number.isFinite(num)) {
    throw new TypeError('Amount must be a finite number');
  }
  return Math.round((num + Number.EPSILON) * 100) / 100;
}

/**
 * Validates and normalizes monetary amounts (Phase 2.2)
 * Rejects NaN, Infinity, negative values (unless explicitly allowed),
 * excessively large values, and > 2 decimal places.
 */
function validateAmount(rawAmount, options = {}) {
  const { allowZero = false, allowNegative = false, max = MAX_AMOUNT } = options;

  if (rawAmount === undefined || rawAmount === null || rawAmount === '') {
    return { valid: false, error: 'Amount is required' };
  }

  const num = Number(rawAmount);

  if (typeof num !== 'number' || Number.isNaN(num) || !Number.isFinite(num)) {
    return { valid: false, error: 'Amount must be a valid, finite number' };
  }

  if (!allowNegative) {
    if (allowZero ? num < 0 : num <= 0) {
      return {
        valid: false,
        error: allowZero ? 'Amount cannot be negative' : 'Amount must be greater than zero',
      };
    }
  }

  if (Math.abs(num) > max) {
    return { valid: false, error: `Amount cannot exceed ${max.toLocaleString('en-US')}` };
  }

  // Decimal precision check: no more than 2 decimal places
  const str = String(rawAmount).trim();
  const decimalIndex = str.indexOf('.');
  if (decimalIndex !== -1 && str.length - decimalIndex - 1 > 2) {
    return { valid: false, error: 'Amount cannot have more than 2 decimal places' };
  }

  return { valid: true, amount: roundTo2Decimals(num) };
}

/**
 * Safely escape strings for regex queries to prevent ReDoS & injection (Phase 2.4)
 */
function escapeRegex(str) {
  if (typeof str !== 'string') return '';
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Sanitize cell values for CSV export to prevent spreadsheet formula injection (Phase 2.7)
 * Values beginning with =, +, -, @, tab, or CR are prepended with a single quote.
 */
function sanitizeCsvCell(val) {
  if (val === null || val === undefined) return '""';
  let str = String(val);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  const escaped = str.replace(/"/g, '""');
  return `"${escaped}"`;
}

/**
 * Validates MongoDB ObjectId
 */
function isValidObjectId(id) {
  return mongoose.Types.ObjectId.isValid(id) && String(new mongoose.Types.ObjectId(id)) === String(id);
}

/**
 * Validates date string or object
 */
function parseValidDate(dateInput) {
  if (!dateInput) return null;
  const d = new Date(dateInput);
  if (isNaN(d.getTime())) return null;
  return d;
}

module.exports = {
  MAX_AMOUNT,
  roundTo2Decimals,
  validateAmount,
  escapeRegex,
  sanitizeCsvCell,
  isValidObjectId,
  parseValidDate,
};
