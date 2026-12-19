const crypto = require('crypto');

/**
 * Issue a cryptographically random CSRF cookie for double-submit verification.
 */
const issueCsrfCookie = (res) => {
  const isProduction = process.env.NODE_ENV === 'production';
  const cookieSameSite = process.env.COOKIE_SAMESITE || 'lax';
  const cookieSecure = process.env.COOKIE_SECURE === 'true' || isProduction;
  const csrfSecret = crypto.randomBytes(32).toString('hex');

  res.cookie('XSRF-TOKEN', csrfSecret, {
    httpOnly: false, // Readable by frontend JS to echo in X-XSRF-TOKEN / X-CSRF-Token
    secure: cookieSecure,
    sameSite: cookieSameSite,
    path: '/',
    expires: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
  });

  return csrfSecret;
};

/**
 * Constant-time string comparison for CSRF tokens.
 */
const timingSafeTokenEquals = (a, b) => {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length === 0 || bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
};

/**
 * CSRF Protection Middleware
 * Protects state-changing requests (POST, PUT, DELETE, PATCH) against CSRF.
 *
 * Security rules:
 * 1. Safe HTTP methods (GET, HEAD, OPTIONS) bypass CSRF token checks.
 * 2. Health endpoint is exempt.
 * 3. If X-CSRF-Token or X-XSRF-TOKEN is supplied, it MUST strictly match
 *    the XSRF-TOKEN cookie via constant-time comparison (NO bypass when cookie is missing).
 * 4. Otherwise requires custom header X-Requested-With: XMLHttpRequest.
 */
const csrfProtection = (req, res, next) => {
  const safeMethods = ['GET', 'HEAD', 'OPTIONS'];
  if (safeMethods.includes(req.method)) {
    return next();
  }

  if (req.path === '/health' || req.path === '/api/health') {
    return next();
  }

  const requestedWith = req.headers['x-requested-with'];
  const headerToken = req.headers['x-csrf-token'] || req.headers['x-xsrf-token'];
  const cookieToken = req.cookies && req.cookies['XSRF-TOKEN'];

  if (headerToken !== undefined) {
    if (
      typeof headerToken !== 'string' ||
      headerToken.length < 16 ||
      typeof cookieToken !== 'string' ||
      cookieToken.length < 16 ||
      !timingSafeTokenEquals(headerToken, cookieToken)
    ) {
      return res.status(403).json({
        success: false,
        message: 'CSRF validation failed: invalid or mismatched CSRF token',
      });
    }
    return next();
  }

  const hasRequestedWith =
    typeof requestedWith === 'string' &&
    requestedWith.toLowerCase() === 'xmlhttprequest';

  if (!hasRequestedWith) {
    return res.status(403).json({
      success: false,
      message: 'CSRF validation failed: missing required CSRF token or X-Requested-With header',
    });
  }

  next();
};

csrfProtection.issueCsrfCookie = issueCsrfCookie;
module.exports = csrfProtection;
