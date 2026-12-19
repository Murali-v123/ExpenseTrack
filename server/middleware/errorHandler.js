const logger = require('../utils/logger');
const { captureException } = require('../utils/errorTracker');

const errorHandler = (err, req, res, next) => {
  let statusCode = err.status || err.statusCode || (res.statusCode === 200 ? 500 : res.statusCode);
  let message = err.message || 'Internal Server Error';

  // Malformed JSON
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    statusCode = 400;
    message = 'Malformed JSON in request body';
  }

  // Payload too large
  if (err.type === 'entity.too.large' || err.status === 413) {
    statusCode = 413;
    message = 'Payload too large. Maximum request size exceeded.';
  }

  // Database connectivity / outage errors -> clean 503
  if (
    err.name === 'MongoNetworkError' ||
    err.name === 'MongoServerSelectionError' ||
    err.name === 'MongooseServerSelectionError'
  ) {
    statusCode = 503;
    message = 'Database temporarily unavailable. Please try again shortly.';
  }

  // Mongoose bad ObjectId
  if (err.name === 'CastError' && err.kind === 'ObjectId') {
    statusCode = 400;
    message = 'Resource not found or invalid ID format';
  }

  // Mongoose duplicate key
  if (err.code === 11000) {
    statusCode = 400;
    const field = err.keyValue ? Object.keys(err.keyValue)[0] : 'field';
    message = `Duplicate value entered for ${field}. Please use another value.`;
  }

  // Mongoose validation error
  if (err.name === 'ValidationError') {
    statusCode = 400;
    message = Object.values(err.errors)
      .map((val) => val.message)
      .join(', ');
  }

  // JWT errors
  if (err.name === 'JsonWebTokenError') {
    statusCode = 401;
    message = 'Invalid authentication token';
  }
  if (err.name === 'TokenExpiredError') {
    statusCode = 401;
    message = 'Authentication token expired';
  }

  if (statusCode >= 500) {
    logger.error(
      {
        requestId: req?.id,
        method: req?.method,
        route: req?.originalUrl,
        statusCode,
        errName: err.name,
        message,
      },
      'Unhandled server error'
    );
    captureException(err, {
      requestId: req?.id,
      route: req?.originalUrl,
      method: req?.method,
    });
  }

  const isDev = process.env.NODE_ENV === 'development';

  res.status(statusCode).json({
    success: false,
    message,
    ...(req?.id && { requestId: req.id }),
    ...(isDev && { stack: err.stack }),
  });
};

module.exports = errorHandler;
