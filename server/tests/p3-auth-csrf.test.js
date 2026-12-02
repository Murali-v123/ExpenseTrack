const request = require('supertest');
const express = require('express');
const jwt = require('jsonwebtoken');
const csrfProtection = require('../middleware/csrf');
const { protect } = require('../middleware/auth');
const errorHandler = require('../middleware/errorHandler');
const appMain = require('../app');
const { connectTestReplSet, clearDatabase, closeDatabase } = require('./helpers/dbHelper');

describe('P3 - CSRF Protection & Auth Middleware Unit Tests', () => {
  const TEST_SECRET = 'a'.repeat(64);

  describe('CSRF Middleware', () => {
    let app;

    beforeAll(() => {
      app = express();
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

    it('rejects POST request without X-Requested-With or X-CSRF-Token with 403', async () => {
      const res = await request(app).post('/test-mutate').send({ data: 123 });
      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/CSRF validation failed/);
    });

    it('rejects PUT request without CSRF headers with 403', async () => {
      const res = await request(app).put('/test-mutate').send({ data: 123 });
      expect(res.status).toBe(403);
    });

    it('rejects DELETE request without CSRF headers with 403', async () => {
      const res = await request(app).delete('/test-mutate');
      expect(res.status).toBe(403);
    });

    it('allows POST request with X-Requested-With: XMLHttpRequest', async () => {
      const res = await request(app)
        .post('/test-mutate')
        .set('X-Requested-With', 'XMLHttpRequest')
        .send({ data: 123 });
      expect(res.status).toBe(200);
      expect(res.body.mutated).toBe(true);
    });

    it('allows POST request with valid X-CSRF-Token', async () => {
      const res = await request(app)
        .post('/test-mutate')
        .set('X-CSRF-Token', 'valid_token_12345678')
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
      expect(res.body.message).toMatch(/Not authorized/);
    });

    it('rejects request with invalid token signature with 401', async () => {
      const invalidToken = jwt.sign({ id: '507f1f77bcf86cd799439011' }, 'wrong_secret_123456789012345678901234', {
        algorithm: 'HS256',
      });
      const res = await request(app)
        .get('/protected')
        .set('Authorization', `Bearer ${invalidToken}`);
      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
    });

    it('rejects token signed with none algorithm', async () => {
      const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
      const payload = Buffer.from(JSON.stringify({ id: '507f1f77bcf86cd799439011' })).toString('base64url');
      const noneToken = `${header}.${payload}.`;

      const res = await request(app)
        .get('/protected')
        .set('Authorization', `Bearer ${noneToken}`);
      expect(res.status).toBe(401);
    });
  });

  describe('Auth End-to-End Integration (Register -> Cookie -> Me -> Login -> Dashboard)', () => {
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

    it('registers, logs in, and accesses /api/auth/me and /api/analytics/dashboard cleanly', async () => {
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
      const regCookies = regRes.headers['set-cookie'];
      expect(regCookies).toBeDefined();

      const loginRes = await request(appMain)
        .post('/api/auth/login')
        .set('X-Requested-With', 'XMLHttpRequest')
        .send({
          email: 'testuser@example.com',
          password: 'Password123',
        });

      expect(loginRes.status).toBe(200);
      expect(loginRes.body.success).toBe(true);
      expect(loginRes.body.token).toBeUndefined();
      const loginCookies = loginRes.headers['set-cookie'];
      expect(loginCookies).toBeDefined();

      const meRes = await request(appMain)
        .get('/api/auth/me')
        .set('Cookie', loginCookies);
      expect(meRes.status).toBe(200);
      expect(meRes.body.user.email).toBe('testuser@example.com');

      const dashRes = await request(appMain)
        .get('/api/analytics/dashboard')
        .set('Cookie', loginCookies);
      expect(dashRes.status).toBe(200);
      expect(dashRes.body.success).toBe(true);
    });

    it('returns 400 (not 500) when email is non-string object on register/login', async () => {
      const regRes = await request(appMain)
        .post('/api/auth/register')
        .set('X-Requested-With', 'XMLHttpRequest')
        .send({
          name: 'Bad User',
          email: {},
          password: 'Password123',
        });
      expect(regRes.status).toBe(400);

      const loginRes = await request(appMain)
        .post('/api/auth/login')
        .set('X-Requested-With', 'XMLHttpRequest')
        .send({
          email: {},
          password: 'Password123',
        });
      expect(loginRes.status).toBe(400);
    });
  });
});
