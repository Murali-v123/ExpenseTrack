const fs = require('fs');
const path = require('path');

describe('P6 - Savings Writer Scan', () => {
  const serverDir = path.resolve(__dirname, '..');
  const controllersDir = path.join(serverDir, 'controllers');
  const routesDir = path.join(serverDir, 'routes');

  const filesToScan = [];

  function collectFiles(dir) {
    if (!fs.existsSync(dir)) return;
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        collectFiles(fullPath);
      } else if (entry.isFile() && entry.name.endsWith('.js')) {
        filesToScan.push(fullPath);
      }
    }
  }

  collectFiles(controllersDir);
  collectFiles(routesDir);

  const writePatterns = [
    /\bSavings\.create\b/,
    /\bSavings\.insertMany\b/,
    /\bSavings\.updateOne\b/,
    /\bSavings\.updateMany\b/,
    /\bSavings\.findOneAndUpdate\b/,
    /\bSavingsControl\.create\b/,
    /\bSavingsControl\.updateOne\b/,
    /\bSavingsControl\.findOneAndUpdate\b/,
  ];

  test('no controllers or routes directly mutate Savings or SavingsControl outside savingsService', () => {
    const violations = [];

    for (const filePath of filesToScan) {
      const relativePath = path.relative(serverDir, filePath).replace(/\\/g, '/');
      // authController's deleteAccount cascades deleteMany, which is account deletion, not savings mutation
      if (relativePath === 'controllers/authController.js') continue;

      const content = fs.readFileSync(filePath, 'utf8');

      for (const pattern of writePatterns) {
        if (pattern.test(content)) {
          violations.push(`${relativePath} matches ${pattern.toString()}`);
        }
      }
    }

    expect(violations).toEqual([]);
  });
});
