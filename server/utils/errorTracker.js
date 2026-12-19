const logger = require('./logger');

/**
 * Optional Error Tracking Hook (Phase 5.4)
 * Forwards unexpected 5xx errors to an external tracker only when SENTRY_DSN
 * (or custom hook) is explicitly configured. Zero paid service required.
 */
function captureException(err, context = {}) {
  if (!process.env.SENTRY_DSN) {
    return false;
  }
  // If @sentry/node is installed in deployment, forward cleanly; otherwise log structured alert
  try {
    const Sentry = require('@sentry/node');
    if (Sentry && typeof Sentry.captureException === 'function') {
      Sentry.captureException(err, { extra: context });
      return true;
    }
  } catch {
    logger.warn({ errName: err?.name, ...context }, 'SENTRY_DSN configured but @sentry/node not installed');
  }
  return false;
}

module.exports = { captureException };
