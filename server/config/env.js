const crypto = require('crypto');

/**
 * Validates required environment variables and production safety guards.
 * Refuses to run if secrets are weak/placeholders or if production Atlas DB
 * is targeted without explicit override.
 */
function validateEnv(options = {}) {
  const { allowAtlas = false } = options;
  const isTestEnv = process.env.NODE_ENV === 'test' || process.env.JEST_WORKER_ID !== undefined;

  // 1. JWT_SECRET Validation
  const jwtSecret = process.env.JWT_SECRET;
  const placeholderPatterns = [
    'change_in_production',
    'super_secret',
    'your_jwt_secret',
    'replace_me',
    'placeholder',
    'dev_jwt_secret',
  ];

  const isPlaceholder = typeof jwtSecret === 'string' && placeholderPatterns.some((pattern) =>
    jwtSecret.toLowerCase().includes(pattern)
  );

  const isInvalid = !jwtSecret || jwtSecret.length < 32 || isPlaceholder;

  if (isInvalid) {
    if (!isTestEnv) {
      console.error('================================================================');
      console.error(' [FATAL] JWT_SECRET configuration error!');
      console.error(' JWT_SECRET is missing, contains placeholder text, or is shorter than 32 characters.');
      console.error(' To generate a cryptographically secure 64-character secret, run:');
      console.error('   node -e "console.log(require(\'crypto\').randomBytes(48).toString(\'hex\'))"');
      console.error(' (Never print, commit, or log secret values)');
      console.error('================================================================');
      process.exit(1);
    } else {
      throw new Error('JWT_SECRET is invalid: must be at least 32 characters and not a placeholder');
    }
  }

  // 2. Production Database Safety Guard
  // In production (NODE_ENV === 'production'), Atlas is the intended target.
  // In development, testing, or auditing, prevent accidental connections to Atlas unless explicitly permitted.
  const isProd = process.env.NODE_ENV === 'production';
  const mongoURI = process.env.MONGODB_URI || '';
  if (mongoURI.includes('mongodb.net') && !isProd) {
    const hasOverride = process.argv.includes('--i-know-this-is-production');
    if (!hasOverride && !allowAtlas) {
      console.error('================================================================');
      console.error(' [FATAL] Production database safety violation!');
      console.error(' MONGODB_URI points to a remote MongoDB Atlas cluster (mongodb.net) while NODE_ENV !== production.');
      console.error(' Connecting to Atlas during development, tests, or automated audits is forbidden.');
      console.error(' Use a local MongoDB instance or replica set instead.');
      console.error(' If this is intentionally run against production, pass: --i-know-this-is-production');
      console.error('================================================================');
      if (!isTestEnv) {
        process.exit(1);
      } else {
        throw new Error('MONGODB_URI points to Atlas without --i-know-this-is-production');
      }
    }
  }

  return {
    JWT_SECRET: jwtSecret,
    NODE_ENV: process.env.NODE_ENV || 'development',
    TRUST_PROXY_HOPS: parseInt(process.env.TRUST_PROXY_HOPS || '1', 10),
    COOKIE_SAMESITE: process.env.COOKIE_SAMESITE || (process.env.NODE_ENV === 'production' ? 'lax' : 'lax'),
    COOKIE_SECURE: process.env.COOKIE_SECURE === 'true' || process.env.NODE_ENV === 'production',
  };
}

module.exports = { validateEnv };
