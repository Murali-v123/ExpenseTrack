const { validateEnv } = require('../config/env');
const { assertSafeDatabase } = require('../scripts/_guard');

describe('P2 - Environment, Startup and Script Guards', () => {
  const originalEnv = process.env;
  const originalArgv = process.argv;

  beforeEach(() => {
    jest.resetModules();
    process.env = { ...originalEnv };
    process.argv = [...originalArgv];
    process.env.NODE_ENV = 'test';
  });

  afterAll(() => {
    process.env = originalEnv;
    process.argv = originalArgv;
  });

  describe('JWT_SECRET Validation', () => {
    it('rejects when JWT_SECRET is missing', () => {
      delete process.env.JWT_SECRET;
      expect(() => validateEnv()).toThrow(/JWT_SECRET is invalid/);
    });

    it('rejects when JWT_SECRET is under 32 characters', () => {
      process.env.JWT_SECRET = 'short_secret_12345';
      expect(() => validateEnv()).toThrow(/JWT_SECRET is invalid/);
    });

    it('rejects when JWT_SECRET contains placeholder text', () => {
      process.env.JWT_SECRET = 'change_in_production_placeholder_key_super_secret_1234567890';
      expect(() => validateEnv()).toThrow(/JWT_SECRET is invalid/);
    });

    it('accepts valid 64-character secret', () => {
      process.env.JWT_SECRET = 'a'.repeat(64);
      const config = validateEnv();
      expect(config.JWT_SECRET).toBe('a'.repeat(64));
    });
  });

  describe('MongoDB Atlas Guard in validateEnv', () => {
    it('blocks Atlas URI in non-production when override flag is absent', () => {
      process.env.JWT_SECRET = 'a'.repeat(64);
      process.env.NODE_ENV = 'development';
      process.env.MONGODB_URI = 'mongodb+srv://user:pass@cluster.mongodb.net/expensetrack';
      process.argv = ['node', 'server.js'];

      expect(() => validateEnv()).toThrow(/MONGODB_URI points to Atlas/);
    });

    it('allows Atlas URI in non-production when --i-know-this-is-production is present', () => {
      process.env.JWT_SECRET = 'a'.repeat(64);
      process.env.NODE_ENV = 'development';
      process.env.MONGODB_URI = 'mongodb+srv://user:pass@cluster.mongodb.net/expensetrack';
      process.argv = ['node', 'server.js', '--i-know-this-is-production'];

      const config = validateEnv();
      expect(config.JWT_SECRET).toBe('a'.repeat(64));
    });

    it('allows Atlas URI in production mode without override flag', () => {
      process.env.JWT_SECRET = 'a'.repeat(64);
      process.env.NODE_ENV = 'production';
      process.env.MONGODB_URI = 'mongodb+srv://user:pass@cluster.mongodb.net/expensetrack';
      process.argv = ['node', 'server.js'];

      const config = validateEnv();
      expect(config.JWT_SECRET).toBe('a'.repeat(64));
    });
  });

  describe('Script Guard (_guard.js)', () => {
    it('throws in test when script targets Atlas without override flag', () => {
      process.env.MONGODB_URI = 'mongodb+srv://user:pass@cluster.mongodb.net/expensetrack';
      process.argv = ['node', 'seed-dev.js'];

      expect(() => assertSafeDatabase('seed-dev')).toThrow(/Production database safety violation in seed-dev/);
    });

    it('allows script when --i-know-this-is-production is supplied', () => {
      process.env.MONGODB_URI = 'mongodb+srv://user:pass@cluster.mongodb.net/expensetrack';
      process.argv = ['node', 'seed-dev.js', '--i-know-this-is-production'];

      expect(() => assertSafeDatabase('seed-dev')).not.toThrow();
    });

    it('allows script when targeting local MongoDB', () => {
      process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/expensetrack_dev';
      process.argv = ['node', 'seed-dev.js'];

      expect(() => assertSafeDatabase('seed-dev')).not.toThrow();
    });
  });
});
