const request = require('supertest');
const express = require('express');
const { handleRestore } = require('../services/restoreService');
const errorHandler = require('../middleware/errorHandler');

describe('P8 - Backup & Restore Safety Unit Tests', () => {
  let app;

  beforeAll(() => {
    app = express();
    app.use(express.json());
    // Attach dummy authenticated user
    app.use((req, res, next) => {
      req.user = { _id: '507f1f77bcf86cd799439011', name: 'Test User' };
      next();
    });
    app.post('/api/export/restore', handleRestore);
    app.use(errorHandler);
  });

  describe('Strict confirmOverwrite Safety Guard', () => {
    it('rejects restore if confirmOverwrite is missing', async () => {
      const res = await request(app)
        .post('/api/export/restore')
        .send({ data: {} });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/confirmOverwrite to boolean true/);
    });

    it('rejects restore if confirmOverwrite is string "true"', async () => {
      const res = await request(app)
        .post('/api/export/restore')
        .send({ confirmOverwrite: 'true', data: {} });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/confirmOverwrite to boolean true/);
    });

    it('rejects restore if confirmOverwrite is truthy 1', async () => {
      const res = await request(app)
        .post('/api/export/restore')
        .send({ confirmOverwrite: 1, data: {} });

      expect(res.status).toBe(400);
    });
  });

  describe('Pre-Mutation Validation (Validate before any DB writes)', () => {
    it('rejects missing data container object', async () => {
      const res = await request(app)
        .post('/api/export/restore')
        .send({ confirmOverwrite: true });

      expect(res.status).toBe(400);
      expect(res.body.message).toMatch(/missing "data" container object/);
    });

    it('rejects invalid expense payload (missing title)', async () => {
      const res = await request(app)
        .post('/api/export/restore')
        .send({
          confirmOverwrite: true,
          data: {
            expenses: [{ amount: 100, category: 'Food', paymentMethod: 'UPI' }],
          },
        });

      expect(res.status).toBe(400);
      expect(res.body.message).toMatch(/missing valid title/);
    });

    it('rejects invalid expense payload (negative amount)', async () => {
      const res = await request(app)
        .post('/api/export/restore')
        .send({
          confirmOverwrite: true,
          data: {
            expenses: [{ title: 'Lunch', amount: -50, category: 'Food', paymentMethod: 'UPI' }],
          },
        });

      expect(res.status).toBe(400);
      expect(res.body.message).toMatch(/invalid amount/);
    });

    it('rejects invalid savings payload (invalid type)', async () => {
      const res = await request(app)
        .post('/api/export/restore')
        .send({
          confirmOverwrite: true,
          data: {
            savings: [{ amount: 500, type: 'transfer' }],
          },
        });

      expect(res.status).toBe(400);
      expect(res.body.message).toMatch(/type must be "deposit" or "withdrawal"/);
    });

    it('rejects invalid budget payload (invalid month)', async () => {
      const res = await request(app)
        .post('/api/export/restore')
        .send({
          confirmOverwrite: true,
          data: {
            budgets: [{ month: 13, year: 2026, amount: 20000 }],
          },
        });

      expect(res.status).toBe(400);
      expect(res.body.message).toMatch(/Invalid budget month/);
    });
  });
});
