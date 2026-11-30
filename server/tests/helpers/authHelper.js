const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const request = require('supertest');
const User = require('../../models/User');

const TEST_JWT_SECRET = 'c0a80101b45aba419dc748c79f588005be64e90bc0a80101b45aba419dc748c7';
const CSRF_HEADERS = { 'x-requested-with': 'XMLHttpRequest' };

/**
 * Generate a dynamic 64-character hex test secret
 */
function generateTestSecret() {
  return crypto.randomBytes(32).toString('hex');
}

/**
 * User factory: creates a user in MongoDB
 */
async function createUser(overrides = {}) {
  const uniqueSuffix = crypto.randomBytes(4).toString('hex');
  const userData = {
    name: 'Test User',
    email: `test_${uniqueSuffix}@example.com`,
    password: 'password123',
    currency: 'INR',
    timezone: 'Asia/Kolkata',
    tokenVersion: 0,
    ...overrides,
  };

  const user = new User(userData);
  await user.save();
  return user;
}

/**
 * Sign JWT token for test user
 */
function signToken(user, secret = TEST_JWT_SECRET, options = {}) {
  return jwt.sign(
    {
      id: user._id.toString(),
      tokenVersion: user.tokenVersion !== undefined ? user.tokenVersion : 0,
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
 * Creates an authenticated Supertest agent for the user
 */
function createAuthAgent(app, user, secret = TEST_JWT_SECRET) {
  const agent = request.agent(app);
  const token = signToken(user, secret);

  // Set the HttpOnly token cookie on the agent
  agent.set('Cookie', [`token=${token}`]);
  agent.set('x-requested-with', 'XMLHttpRequest');

  return { agent, token, user };
}

module.exports = {
  TEST_JWT_SECRET,
  CSRF_HEADERS,
  generateTestSecret,
  createUser,
  signToken,
  createAuthAgent,
};
