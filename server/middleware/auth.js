const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Session = require('../models/Session');

const protect = async (req, res, next) => {
  let token;

  // 1. Check HTTP-only cookie first
  if (req.cookies && req.cookies.token) {
    token = req.cookies.token;
  }
  // 2. Fallback to Authorization header Bearer token
  else if (
    req.headers.authorization &&
    req.headers.authorization.startsWith('Bearer')
  ) {
    token = req.headers.authorization.split(' ')[1];
  }

  if (!token) {
    return res.status(401).json({
      success: false,
      message: 'Not authorized. Please log in to access this resource.',
    });
  }

  const jwtSecret = process.env.JWT_SECRET;
  if (!jwtSecret || jwtSecret.length < 32) {
    return res.status(500).json({
      success: false,
      message: 'Authentication service configuration error.',
    });
  }

  try {
    const decoded = jwt.verify(token, jwtSecret, {
      algorithms: ['HS256'],
    });

    if (!decoded.id || !decoded.jti) {
      return res.status(401).json({
        success: false,
        message: 'Not authorized. Invalid session token.',
      });
    }

    const [user, session] = await Promise.all([
      User.findById(decoded.id).select('-passwordHash'),
      Session.findOne({ jti: decoded.jti, userId: decoded.id }),
    ]);

    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'The user belonging to this token no longer exists.',
      });
    }

    // Global revocation check via tokenVersion (logout-all / password change)
    const tokenVersion = decoded.tokenVersion !== undefined ? decoded.tokenVersion : 0;
    const userVersion = user.tokenVersion !== undefined ? user.tokenVersion : 0;
    if (tokenVersion !== userVersion) {
      return res.status(401).json({
        success: false,
        message: 'Token has been revoked. Please log in again.',
      });
    }

    // Per-device session revocation check (single-device logout)
    if (!session || session.isRevoked || session.expiresAt <= new Date()) {
      return res.status(401).json({
        success: false,
        message: 'Session has been revoked or expired. Please log in again.',
      });
    }

    req.user = user;
    req.session = session;
    next();
  } catch (error) {
    return res.status(401).json({
      success: false,
      message: 'Not authorized. Token is invalid or expired.',
      error: error.name === 'TokenExpiredError' ? 'Token expired' : 'Invalid token',
    });
  }
};

module.exports = { protect };
