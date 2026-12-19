/**
 * NoSQL Injection & Prototype Pollution Guard
 * Recursively inspects req.body, req.query, and req.params and rejects
 * MongoDB operator keys starting with '$', keys containing '.', or
 * prototype-pollution keys ('__proto__', 'constructor', 'prototype').
 */
const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function findUnsafeKey(value, path = '') {
  if (value === null || value === undefined || typeof value !== 'object') {
    return null;
  }

  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      const found = findUnsafeKey(value[i], `${path}[${i}]`);
      if (found) return found;
    }
    return null;
  }

  // Only inspect own enumerable keys; reject dangerous keys cleanly
  for (const key of Object.keys(value)) {
    if (key.startsWith('$') || key.includes('.') || DANGEROUS_KEYS.has(key)) {
      return path ? `${path}.${key}` : key;
    }
    const found = findUnsafeKey(value[key], path ? `${path}.${key}` : key);
    if (found) return found;
  }

  return null;
}

const sanitizeInputs = (req, res, next) => {
  const sources = [
    ['body', req.body],
    ['query', req.query],
    ['params', req.params],
  ];

  for (const [label, target] of sources) {
    const unsafe = findUnsafeKey(target);
    if (unsafe) {
      return res.status(400).json({
        success: false,
        message: `Invalid request ${label}: prohibited operator or key "${unsafe}"`,
      });
    }
  }

  next();
};

module.exports = { sanitizeInputs, findUnsafeKey };
