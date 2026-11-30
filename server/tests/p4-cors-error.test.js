const request = require('supertest');
const app = require('../app');

describe('P4 - CORS and Error Handling Security Tests', () => {
  describe('CORS Allowlist Security', () => {
    it('blocks unauthorized origin with HTTP 403', async () => {
      const res = await request(app)
        .get('/api/health')
        .set('Origin', 'https://malicious-site.attacker.com');

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/Not allowed by CORS policy/);
      expect(res.headers['access-control-allow-origin']).toBeUndefined();
    });

    it('permits authorized origin from allowlist', async () => {
      const res = await request(app)
        .get('/api/health')
        .set('Origin', 'http://localhost:5173');

      // Health endpoint returns 200 or 503 depending on DB, but CORS origin must be allowed
      expect(res.headers['access-control-allow-origin']).toBe('http://localhost:5173');
      expect(res.headers['access-control-allow-credentials']).toBe('true');
    });
  });

  describe('Error Handling Middleware', () => {
    it('returns HTTP 400 for malformed JSON request bodies', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .set('Content-Type', 'application/json')
        .set('X-Requested-With', 'XMLHttpRequest')
        .send('{"email": "test@example.com", "password": '); // truncated malformed JSON

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/Malformed JSON/);
    });

    it('does not leak internal error stack traces in response', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .set('Content-Type', 'application/json')
        .set('X-Requested-With', 'XMLHttpRequest')
        .send('{"email": "bad json');

      expect(res.body.stack).toBeUndefined();
    });
  });
});
