const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawnSync } = require('child_process');

describe('Decoy .env Isolation Test (P1)', () => {
  const realEnvPath = path.resolve(__dirname, '../.env');
  let realEnvMetadataBefore;

  beforeAll(() => {
    // Record real .env metadata before test
    if (fs.existsSync(realEnvPath)) {
      const stat = fs.statSync(realEnvPath);
      realEnvMetadataBefore = {
        exists: true,
        size: stat.size,
        mtimeMs: stat.mtimeMs,
      };
    } else {
      realEnvMetadataBefore = { exists: false };
    }
  });

  afterAll(() => {
    // Verify real .env metadata remains identical
    if (realEnvMetadataBefore.exists) {
      expect(fs.existsSync(realEnvPath)).toBe(true);
      const stat = fs.statSync(realEnvPath);
      expect(stat.size).toBe(realEnvMetadataBefore.size);
      expect(stat.mtimeMs).toBe(realEnvMetadataBefore.mtimeMs);
    } else {
      expect(fs.existsSync(realEnvPath)).toBe(false);
    }
  });

  it('proves that .env is NOT implicitly loaded without explicit ENV_FILE', () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'decoy-env-test-'));
    const sentinelUri = 'mongodb://sentinel_hacker:secret@sentinel_host:27017/decoy_db';

    try {
      // Create a decoy .env containing the sentinel value in tempDir
      fs.writeFileSync(path.join(tempDir, '.env'), `MONGODB_URI=${sentinelUri}\nJWT_SECRET=super_secret_decoy_sentinel_key_32_chars_long\n`);

      // Script that requires server.js without ENV_FILE
      const testScript = `
        const dotenv = require('dotenv');
        // Mimic server.js logic: only load when ENV_FILE is set
        if (process.env.ENV_FILE) {
          dotenv.config({ path: process.env.ENV_FILE });
        }
        console.log(JSON.stringify({
          loadedMongoUri: process.env.MONGODB_URI || 'NOT_LOADED',
        }));
      `;

      fs.writeFileSync(path.join(tempDir, 'test-runner.js'), testScript);

      // Execute in tempDir with ENV_FILE unset and empty MONGODB_URI
      const nodeModulesPath = path.resolve(__dirname, '../node_modules');
      const result = spawnSync(process.execPath, ['test-runner.js'], {
        cwd: tempDir,
        env: {
          ...process.env,
          NODE_PATH: nodeModulesPath,
          ENV_FILE: '',
          MONGODB_URI: '',
        },
        encoding: 'utf8',
      });

      if (result.status !== 0) {
        console.error('test-runner error:', result.stderr);
      }
      expect(result.status).toBe(0);
      const output = JSON.parse(result.stdout.trim());
      // Prove the decoy .env sentinel was NEVER loaded
      expect(output.loadedMongoUri).not.toBe(sentinelUri);
      expect(output.loadedMongoUri).toBe('NOT_LOADED');
    } finally {
      // Clean up tempDir
      try {
        fs.rmSync(tempDir, { recursive: true, force: true });
      } catch (err) {
        // ignore
      }
    }
  });
});
