const request = require('supertest');
const express = require('express');
const cookieParser = require('cookie-parser');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const csrfProtection = require('../middleware/csrf');
const { protect } = require('../middleware/auth');
const errorHandler = require('../middleware/errorHandler');
const appMain = require('../app');
const { connectTestReplSet, clearDatabase, closeDatabase } = require('./helpers/dbHelper');

describe('P3 - CSRF Protection, Auth Middleware & Session Security Tests', () => {
  const TEST_SECRET = 'a'.repeat(64);

  describe('CSRF Middleware (Double-Submit & Missing/Mismatched Tokens)', () => {
    let app;

    beforeAll(() => {
      app = express();
      app.use(cookieParser());
      app.use(express.json());
      app.use(csrfProtection);
      app.get('/test-safe', (req, res) => res.json({ ok: true }));
      app.post('/test-mutate', (req, res) => res.json({ mutated: true }));
      app.put('/test-mutate', (req, res) => res.json({ mutated: true }));
      app.delete('/test-mutate', (req, res) => res.json({ mutated: true }));
    });

    it('allows GET requests without CSRF headers', async () => {
      const res = await request(app).get('/test-safe');
      expect(res.status).toBe(200);
      expect(res.body.ok).toBe(true);
    });

    it('rejects POST request without X-Requested-With or CSRF token with 403', async () => {
      const res = await request(app).post('/test-mutate').send({ data: 123 });
      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/CSRF validation failed/);
    });

    it('rejects PUT and DELETE requests without CSRF headers with 403', async () => {
      const putRes = await request(app).put('/test-mutate').send({ data: 123 });
      const delRes = await request(app).delete('/test-mutate');
      expect(putRes.status).toBe(403);
      expect(delRes.status).toBe(403);
    });

    it('rejects X-CSRF-Token when XSRF-TOKEN cookie is missing (no insecure bypass)', async () => {
      const res = await request(app)
        .post('/test-mutate')
        .set('X-CSRF-Token', 'arbitrary_token_at_least_16_chars')
        .send({ data: 123 });
      expect(res.status).toBe(403);
      expect(res.body.message).toMatch(/invalid or mismatched CSRF token/);
    });

    it('rejects mismatched X-CSRF-Token vs XSRF-TOKEN cookie with 403', async () => {
      const cookieTok = crypto.randomBytes(16).toString('hex');
      const wrongTok = crypto.randomBytes(16).toString('hex');
      const res = await request(app)
        .post('/test-mutate')
        .set('Cookie', [`XSRF-TOKEN=${cookieTok}`])
        .set('X-CSRF-Token', wrongTok)
        .send({ data: 123 });
      expect(res.status).toBe(403);
    });

    it('allows POST request with genuine matching XSRF-TOKEN cookie and X-CSRF-Token header', async () => {
      const token = crypto.randomBytes(16).toString('hex');
      const res = await request(app)
        .post('/test-mutate')
        .set('Cookie', [`XSRF-TOKEN=${token}`])
        .set('X-CSRF-Token', token)
        .send({ data: 123 });
      expect(res.status).toBe(200);
      expect(res.body.mutated).toBe(true);
    });

    it('allows POST request with X-Requested-With: XMLHttpRequest', async () => {
      const res = await request(app)
        .post('/test-mutate')
        .set('X-Requested-With', 'XMLHttpRequest')
        .send({ data: 123 });
      expect(res.status).toBe(200);
      expect(res.body.mutated).toBe(true);
    });
  });

  describe('JWT Verification & Auth Guard', () => {
    let app;
    const originalEnv = process.env.JWT_SECRET;

    beforeAll(() => {
      process.env.JWT_SECRET = TEST_SECRET;
      app = express();
      app.use(express.json());
      app.get('/protected', protect, (req, res) => res.json({ user: req.user }));
      app.use(errorHandler);
    });

    afterAll(() => {
      process.env.JWT_SECRET = originalEnv;
    });

    it('rejects request with missing token with 401', async () => {
      const res = await request(app).get('/protected');
      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
    });

    it('rejects request with invalid token signature with 401', async () => {
      const invalidToken = jwt.sign(
        { id: '507f1f77bcf86cd799439011', jti: crypto.randomUUID() },
        'wrong_secret_123456789012345678901234',
        { algorithm: 'HS256' }
      );
      const res = await request(app)
        .get('/protected')
        .set('Authorization', `Bearer ${invalidToken}`);
      expect(res.status).toBe(401);
    });

    it('rejects token signed with none algorithm', async () => {
      const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
      const payload = Buffer.from(JSON.stringify({ id: '507f1f77bcf86cd799439011', jti: 'x' })).toString('base64url');
      const noneToken = `${header}.${payload}.`;

      const res = await request(app)
        .get('/protected')
        .set('Authorization', `Bearer ${noneToken}`);
      expect(res.status).toBe(401);
    });
  });

  describe('Auth End-to-End Integration, Session Revocation & Lockout', () => {
    const originalJwtSecret = process.env.JWT_SECRET;

    beforeAll(async () => {
      process.env.JWT_SECRET = TEST_SECRET;
      await connectTestReplSet();
    });

    afterEach(async () => {
      await clearDatabase();
    });

    afterAll(async () => {
      await closeDatabase();
      process.env.JWT_SECRET = originalJwtSecret;
    });

    it('issues XSRF-TOKEN, registers, logs in, and accesses /api/auth/me and /api/analytics/dashboard', async () => {
      const csrfRes = await request(appMain).get('/api/auth/csrf-token');
      expect(csrfRes.status).toBe(200);
      expect(csrfRes.headers['set-cookie'].some((c) => c.startsWith('XSRF-TOKEN='))).toBe(true);

      const regRes = await request(appMain)
        .post('/api/auth/register')
        .set('X-Requested-With', 'XMLHttpRequest')
        .send({
          name: 'Test User',
          email: 'testuser@example.com',
          password: 'Password123',
          confirmPassword: 'Password123',
        });

      expect(regRes.status).toBe(201);
      expect(regRes.body.success).toBe(true);
      expect(regRes.body.token).toBeUndefined();
      expect(regRes.headers['set-cookie'].some((c) => c.startsWith('token='))).toBe(true);

      const loginRes = await request(appMain)
        .post('/api/auth/login')
        .set('X-Requested-With', 'XMLHttpRequest')
        .send({
          email: 'testuser@example.com',
          password: 'Password123',
        });

      expect(loginRes.status).toBe(200);
      const loginCookies = loginRes.headers['set-cookie'];

      const meRes = await request(appMain).get('/api/auth/me').set('Cookie', loginCookies);
      expect(meRes.status).toBe(200);
      expect(meRes.body.user.email).toBe('testuser@example.com');

      const dashRes = await request(appMain).get('/api/analytics/dashboard').set('Cookie', loginCookies);
      expect(dashRes.status).toBe(200);
      expect(dashRes.body.success).toBe(true);
    });

    it('returns non-disclosing 400 on duplicate email registration and 400 on malformed payloads', async () => {
      await request(appMain)
        .post('/api/auth/register')
        .set('X-Requested-With', 'XMLHttpRequest')
        .send({ name: 'First User', email: 'dup@example.com', password: 'Password123' });

      const dupRes = await request(appMain)
        .post('/api/auth/register')
        .set('X-Requested-With', 'XMLHttpRequest')
        .send({ name: 'Second User', email: 'dup@example.com', password: 'Password123' });
      expect(dupRes.status).toBe(400);
      expect(dupRes.body.message).not.toMatch(/already exists/i);

      const objEmailRes = await request(appMain)
        .post('/api/auth/register')
        .set('X-Requested-With', 'XMLHttpRequest')
        .send({ name: 'Bad User', email: {}, password: 'Password123' });
      expect(objEmailRes.status).toBe(400);
    });

    it('revokes only current session on logout (stolen token rejected) while preserving other device session, and revokes all on logout-all', async () => {
      await request(appMain)
        .post('/api/auth/register')
        .set('X-Requested-With', 'XMLHttpRequest')
        .send({ name: 'Multi Device', email: 'devices@example.com', password: 'Password123' });

      const dev1Login = await request(appMain)
        .post('/api/auth/login')
        .set('X-Requested-With', 'XMLHttpRequest')
        .send({ email: 'devices@example.com', password: 'Password123' });
      const dev1Cookies = dev1Login.headers['set-cookie'];

      const dev2Login = await request(appMain)
        .post('/api/auth/login')
        .set('X-Requested-With', 'XMLHttpRequest')
        .send({ email: 'devices@example.com', password: 'Password123' });
      const dev2Cookies = dev2Login.headers['set-cookie'];

      // Logout device 1
      const logoutRes = await request(appMain)
        .post('/api/auth/logout')
        .set('X-Requested-With', 'XMLHttpRequest')
        .set('Cookie', dev1Cookies);
      expect(logoutRes.status).toBe(200);

      // Replaying old device 1 cookie must fail with 401
      const replayDev1 = await request(appMain).get('/api/auth/me').set('Cookie', dev1Cookies);
      expect(replayDev1.status).toBe(401);

      // Device 2 remains active
      const checkDev2 = await request(appMain).get('/api/auth/me').set('Cookie', dev2Cookies);
      expect(checkDev2.status).toBe(200);

      // Logout-all from device 2 revokes device 2 too
      const logoutAllRes = await request(appMain)
        .post('/api/auth/logout-all')
        .set('X-Requested-With', 'XMLHttpRequest')
        .set('Cookie', dev2Cookies);
      expect(logoutAllRes.status).toBe(200);

      const replayDev2 = await request(appMain).get('/api/auth/me').set('Cookie', dev2Cookies);
      expect(replayDev2.status).toBe(401);
    });

    it('locks account temporarily after 5 consecutive failed login attempts', async () => {
      await request(appMain)
        .post('/api/auth/register')
        .set('X-Requested-With', 'XMLHttpRequest')
        .send({ name: 'Lock User', email: 'locktest@example.com', password: 'CorrectPassword123' });

      for (let i = 0; i < 5; i++) {
        const failRes = await request(appMain)
          .post('/api/auth/login')
          .set('X-Requested-With', 'XMLHttpRequest')
          .send({ email: 'locktest@example.com', password: 'WrongPassword' });
        expect(failRes.status).toBe(401);
      }

      // 6th attempt even with correct password is locked with 429
      const lockedRes = await request(appMain)
        .post('/api/auth/login')
        .set('X-Requested-With', 'XMLHttpRequest')
        .send({ email: 'locktest@example.com', password: 'CorrectPassword123' });
      expect(lockedRes.status).toBe(429);
      expect(lockedRes.body.message).toMatch(/temporarily locked/i);
    });
  });
});
