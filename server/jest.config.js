module.exports = {
  testEnvironment: 'node',
  testTimeout: 60000,
  verbose: true,
  testMatch: ['**/tests/**/*.test.js'],
  clearMocks: true,
  restoreMocks: true,
  collectCoverageFrom: [
    'controllers/**/*.js',
    'services/**/*.js',
    'middleware/**/*.js',
    'utils/**/*.js',
  ],
  coverageThreshold: {
    global: {
      statements: 70,
      lines: 70,
    },
    './services/': {
      statements: 80,
      lines: 80,
    },
    './utils/': {
      statements: 80,
      lines: 80,
    },
  },
};
