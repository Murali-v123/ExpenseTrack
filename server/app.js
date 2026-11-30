const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const cookieParser = require('cookie-parser');
const errorHandler = require('./middleware/errorHandler');
const csrfProtection = require('./middleware/csrf');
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

// Logging (development only, skipped in test)
if (process.env.NODE_ENV === 'development') {
  app.use(morgan('dev'));
}

// Cookie parser
app.use(cookieParser());

// Body parser: 10MB limit for restore route only, 1MB everywhere else
app.use('/api/export/restore', express.json({ limit: '10mb' }));
app.use('/api/export/restore', express.urlencoded({ extended: true, limit: '10mb' }));

app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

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
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'X-CSRF-Token'],
    optionsSuccessStatus: 204,
  })
);

// General rate limiter on all API endpoints
app.use('/api', generalLimiter);

// CSRF Protection on all state-changing requests
app.use('/api', csrfProtection);

// Truthful Health check endpoint
app.get('/api/health', (req, res) => {
  const mongoose = require('mongoose');
  const dbState = mongoose.connection.readyState;
  // 1 = connected, 2 = connecting, 0 = disconnected, 3 = disconnecting
  const isDbReady = dbState === 1;

  if (!isDbReady) {
    return res.status(503).json({
      status: 'degraded',
      database: 'disconnected',
      message: 'Database is not connected or ready',
      timestamp: new Date().toISOString(),
      environment: process.env.NODE_ENV || 'development',
    });
  }

  res.status(200).json({
    status: 'ok',
    database: 'connected',
    message: 'ExpenseTrack API is running smoothly',
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV || 'development',
  });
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
