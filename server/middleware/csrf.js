/**
 * CSRF Protection Middleware
 * Protects state-changing requests (POST, PUT, DELETE, PATCH)
 * against Cross-Site Request Forgery.
 * Requires custom header: 'X-Requested-With: XMLHttpRequest' or 'X-CSRF-Token'.
 */
const csrfProtection = (req, res, next) => {
  // Safe HTTP methods do not modify server state
  const safeMethods = ['GET', 'HEAD', 'OPTIONS'];
  if (safeMethods.includes(req.method)) {
    return next();
  }

  // Exempt health check if accessed via any method
  if (req.path === '/health' || req.path === '/api/health') {
    return next();
  }

  const requestedWith = req.headers['x-requested-with'];
  const csrfToken = req.headers['x-csrf-token'];
  const xsrfCookie = req.cookies && req.cookies['XSRF-TOKEN'];

  // Check 1: Custom header 'X-Requested-With: XMLHttpRequest'
  const hasRequestedWith =
    typeof requestedWith === 'string' &&
    requestedWith.toLowerCase() === 'xmlhttprequest';

  // Check 2: Custom token header or double-submit matching
  const hasValidCsrfToken =
    typeof csrfToken === 'string' &&
    csrfToken.length >= 8 &&
    (!xsrfCookie || csrfToken === xsrfCookie);

  if (!hasRequestedWith && !hasValidCsrfToken) {
    return res.status(403).json({
      success: false,
      message: 'CSRF validation failed: missing required X-Requested-With or X-CSRF-Token header on state-changing request',
    });
  }

  next();
};

module.exports = csrfProtection;
