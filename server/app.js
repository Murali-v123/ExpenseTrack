const crypto = require('crypto');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const mongoose = require('mongoose');
const logger = require('./utils/logger');
const { getIndexDiagnostics, verifyCriticalIndexes } = require('./config/db');
const errorHandler = require('./middleware/errorHandler');
const csrfProtection = require('./middleware/csrf');
const { sanitizeInputs } = require('./middleware/sanitize');
const { generalLimiter } = require('./middleware/rateLimiter');

// Create and configure Express Application
// (Has no listen call, no database connection, no startup side effects)
const app = express();

// Trust proxy configuration based on deployment topology (default: 1 hop)
const trustProxyHops = process.env.TRUST_PROXY_HOPS !== undefined
  ? parseInt(process.env.TRUST_PROXY_HOPS, 10)
  : 1;
app.set('trust proxy', isNaN(trustProxyHops) ? 1 : trustProxyHops);

// Security HTTP headers with Helmet and Content Security Policy
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:', 'blob:'],
        connectSrc: ["'self'", process.env.CLIENT_URL || 'http://localhost:5173'],
        fontSrc: ["'self'"],
        objectSrc: ["'none'"],
        frameAncestors: ["'none'"],
      },
    },
    crossOriginEmbedderPolicy: false,
  })
);

// Structured Request ID & Access Logging (Phase 5.3)
app.use((req, res, next) => {
  req.id = req.headers['x-request-id'] || crypto.randomUUID();
  res.setHeader('X-Request-Id', req.id);
  const start = process.hrtime.bigint();
  res.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - start) / 1e6;
    logger.info({
      requestId: req.id,
      method: req.method,
      route: req.originalUrl,
      status: res.statusCode,
      durationMs: Math.round(durationMs * 100) / 100,
    });
  });
  next();
});

// Cookie parser
app.use(cookieParser());

// Body parser: 10MB limit for restore route only, 1MB everywhere else
app.use('/api/export/restore', express.json({ limit: '10mb' }));
app.use('/api/export/restore', express.urlencoded({ extended: true, limit: '10mb' }));

app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

// Global NoSQL operator & prototype pollution rejection
app.use(sanitizeInputs);

// Strict CORS allowlist
const getAllowedOrigins = () => {
  const origins = [
    'http://localhost:5173',
    'http://localhost:3000',
    'http://127.0.0.1:5173',
    'http://127.0.0.1:3000',
    process.env.CLIENT_URL,
  ].filter(Boolean);
  return origins;
};

app.use(
  cors({
    origin: function (origin, callback) {
      // Allow requests with no origin (mobile apps, curl, internal supertest)
      if (!origin) {
        return callback(null, true);
      }
      const allowed = getAllowedOrigins();
      if (allowed.indexOf(origin) !== -1) {
        return callback(null, true);
      }
      // Return error for disallowed origin
      const corsError = new Error('Not allowed by CORS policy: Origin is not in the allowlist.');
      corsError.status = 403;
      corsError.statusCode = 403;
      return callback(corsError);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'X-CSRF-Token', 'X-XSRF-TOKEN'],
    optionsSuccessStatus: 204,
  })
);

// General rate limiter on all API endpoints
app.use('/api', generalLimiter);

// CSRF Protection on all state-changing requests
app.use('/api', csrfProtection);

// Meaningful Health Check Endpoint (Phase 5.1)
// Performs lightweight real DB ping + reports critical index diagnostics
app.get('/api/health', async (req, res) => {
  const dbState = mongoose.connection.readyState;
  if (dbState !== 1 || !mongoose.connection.db) {
    return res.status(503).json({
      status: 'degraded',
      database: 'disconnected',
      message: 'Database is not connected or ready',
      timestamp: new Date().toISOString(),
      environment: process.env.NODE_ENV || 'development',
    });
  }

  try {
    await mongoose.connection.db.admin().ping();
  } catch {
    return res.status(503).json({
      status: 'degraded',
      database: 'unreachable',
      message: 'Database ping failed',
      timestamp: new Date().toISOString(),
      environment: process.env.NODE_ENV || 'development',
    });
  }

  let idxDiag = getIndexDiagnostics();
  if (!idxDiag.checked) {
    idxDiag = await verifyCriticalIndexes();
  }

  res.status(200).json({
    status: idxDiag.healthy ? 'ok' : 'degraded',
    database: 'connected',
    indexes: idxDiag.details,
    degradedFeatures: idxDiag.degradedFeatures,
    message: idxDiag.healthy
      ? 'ExpenseTrack API is healthy'
      : 'API is operational with degraded index diagnostics',
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV || 'development',
  });
});

// Database outage guard for all operational API routes (Phase 5.5)
app.use('/api', (req, res, next) => {
  if (mongoose.connection.readyState !== 1) {
    return res.status(503).json({
      success: false,
      message: 'Database temporarily unavailable. Please try again shortly.',
      requestId: req.id,
    });
  }
  next();
});

// Mount Routes
app.use('/api/auth', require('./routes/authRoutes'));
app.use('/api/expenses', require('./routes/expenseRoutes'));
app.use('/api/income', require('./routes/incomeRoutes'));
app.use('/api/savings', require('./routes/savingsRoutes'));
app.use('/api/savings/goals', require('./routes/savingsGoalRoutes'));
app.use('/api/budget', require('./routes/budgetRoutes'));
app.use('/api/analytics', require('./routes/analyticsRoutes'));
app.use('/api/recurring', require('./routes/recurringRoutes'));
app.use('/api/categories', require('./routes/categoryRoutes'));
app.use('/api/calendar', require('./routes/calendarRoutes'));
app.use('/api/search', require('./routes/searchRoutes'));
app.use('/api/export', require('./routes/exportRoutes'));

// 404 Handler for unhandled routes
app.use((req, res, next) => {
  res.status(404).json({
    success: false,
    message: `API endpoint ${req.method} ${req.originalUrl} not found`,
  });
});

// Centralized Error Handler
app.use(errorHandler);

module.exports = app;
