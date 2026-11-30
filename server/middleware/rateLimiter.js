const rateLimit = require('express-rate-limit');

// Helper to normalize email from request body
const getNormalizedEmail = (req) => {
  if (req.body && typeof req.body.email === 'string') {
    return req.body.email.toLowerCase().trim();
  }
  return 'anonymous';
};

// 1. General API Rate Limiter: 300 requests / 15 min per IP
const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  message: {
    success: false,
    message: 'Too many requests from this IP, please try again after 15 minutes',
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// 2. Strict IP Limiter: 30 requests / 15 min per IP (sensitive endpoints)
const ipStrictLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: {
    success: false,
    message: 'Too many attempts from this IP, please try again after 15 minutes',
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// 3. Auth Limiter (IP + Email): 10 attempts / 15 min keyed on IP + normalized email
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  keyGenerator: (req) => {
    return `${req.ip}_${getNormalizedEmail(req)}`;
  },
  message: {
    success: false,
    message: 'Too many authentication attempts for this account from this IP. Please try again after 15 minutes.',
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// 4. Email-only Rate Limiter: 30 failed attempts / 60 min across any IP (brute-force defense)
const emailAuthLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 30,
  skipSuccessfulRequests: true,
  keyGenerator: (req) => {
    return `email_${getNormalizedEmail(req)}`;
  },
  message: {
    success: false,
    message: 'Too many failed attempts for this email address. Please try again in an hour.',
  },
  standardHeaders: true,
  legacyHeaders: false,
});

module.exports = {
  generalLimiter,
  ipStrictLimiter,
  authLimiter,
  emailAuthLimiter,
};
