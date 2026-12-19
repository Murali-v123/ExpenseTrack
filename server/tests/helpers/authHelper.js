const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const request = require('supertest');
const User = require('../../models/User');
const Session = require('../../models/Session');

const TEST_JWT_SECRET = 'c0a80101b45aba419dc748c79f588005be64e90bc0a80101b45aba419dc748c7';
const CSRF_HEADERS = { 'x-requested-with': 'XMLHttpRequest' };

function generateTestSecret() {
  return crypto.randomBytes(32).toString('hex');
}

/**
 * User factory: creates a user in MongoDB with proper passwordHash
 */
async function createUser(overrides = {}) {
  const uniqueSuffix = crypto.randomBytes(4).toString('hex');
  const { password, ...rest } = overrides;
  const userData = {
    name: 'Test User',
    email: `test_${uniqueSuffix}@example.com`,
    passwordHash: password || 'Password123!',
    currency: 'INR',
    timezone: 'Asia/Kolkata',
    tokenVersion: 0,
    ...rest,
  };

  const user = new User(userData);
  await user.save();
  return user;
}

/**
 * Create a persisted Session and signed HS256 JWT with jti
 */
async function createSessionAndToken(user, secret = TEST_JWT_SECRET, options = {}) {
  const jti = options.jti || crypto.randomUUID();
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
  await Session.create({
    userId: user._id,
    jti,
    isRevoked: false,
    expiresAt,
  });

  const token = jwt.sign(
    {
      id: user._id.toString(),
      tokenVersion: user.tokenVersion !== undefined ? user.tokenVersion : 0,
      jti,
    },
    secret,
    {
      algorithm: 'HS256',
      expiresIn: '1d',
      ...options,
    }
  );

  return { token, jti };
}

/**
 * Legacy sync helper (when jti session check is tested separately)
 */
function signToken(user, secret = TEST_JWT_SECRET, options = {}) {
  return jwt.sign(
    {
      id: user._id.toString(),
      tokenVersion: user.tokenVersion !== undefined ? user.tokenVersion : 0,
      jti: options.jti || crypto.randomUUID(),
    },
    secret,
    {
      algorithm: 'HS256',
      expiresIn: '1d',
      ...options,
    }
  );
}

/**
 * Creates an authenticated Supertest agent with valid Session + CSRF double-submit cookies
 */
async function createAuthAgent(app, user, secret = TEST_JWT_SECRET) {
  const agent = request.agent(app);
  const { token, jti } = await createSessionAndToken(user, secret);
  const csrfToken = crypto.randomBytes(32).toString('hex');

  agent.set('Cookie', `token=${token}; XSRF-TOKEN=${csrfToken}`);
  agent.set('x-requested-with', 'XMLHttpRequest');
  agent.set('x-xsrf-token', csrfToken);

  return { agent, token, jti, csrfToken, user };
}

module.exports = {
  TEST_JWT_SECRET,
  CSRF_HEADERS,
  generateTestSecret,
  createUser,
  createSessionAndToken,
  signToken,
  createAuthAgent,
};
