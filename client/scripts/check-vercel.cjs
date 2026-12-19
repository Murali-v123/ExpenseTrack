#!/usr/bin/env node
/**
 * Build-time deployment & secret hygiene validation for Vite client builds.
 * 1. Fails immediately if any VITE_* env var leaks backend secrets or MongoDB URIs.
 * 2. Fails on Vercel/strict deploy builds if vercel.json still contains the placeholder URL
 *    or if VITE_API_URL contains placeholder values.
 */
'use strict';

const fs = require('fs');
const path = require('path');

const vercelPath = path.resolve(__dirname, '../vercel.json');
const isVercelDeploy = process.env.VERCEL === '1' || process.env.STRICT_DEPLOY_CHECK === 'true';

// 1. Check VITE_* environment variables for accidental backend secret exposure
const forbiddenNamePatterns = [/JWT/i, /SECRET/i, /MONGO/i, /DATABASE/i, /COOKIE/i, /PASSWORD/i];
const forbiddenValuePatterns = [/mongodb(\+srv)?:\/\//i, /mongodb\.net/i];

for (const [key, val] of Object.entries(process.env)) {
  if (!key.startsWith('VITE_')) continue;
  if (forbiddenNamePatterns.some((re) => re.test(key))) {
    console.error(`[FATAL] Unsafe frontend env var name detected: ${key}`);
    process.exit(1);
  }
  if (typeof val === 'string' && forbiddenValuePatterns.some((re) => re.test(val))) {
    console.error(`[FATAL] Backend connection string detected inside frontend env var ${key}`);
    process.exit(1);
  }
  if (typeof val === 'string' && /REPLACE_WITH_/i.test(val)) {
    console.error(`[FATAL] Placeholder value detected in ${key}`);
    process.exit(1);
  }
}

// 2. Validate vercel.json rewrite target
if (fs.existsSync(vercelPath)) {
  const raw = fs.readFileSync(vercelPath, 'utf8');
  if (raw.includes('REPLACE_WITH_RENDER_BACKEND_URL')) {
    if (isVercelDeploy && !process.env.VITE_API_URL) {
      console.error(
        '[FATAL] client/vercel.json still contains REPLACE_WITH_RENDER_BACKEND_URL and VITE_API_URL is unset.'
      );
      process.exit(1);
    } else {
      console.warn(
        '[deploy-check] Note: client/vercel.json contains REPLACE_WITH_RENDER_BACKEND_URL placeholder (configure before Vercel deploy).'
      );
    }
  }
}

console.log('[deploy-check] Client build environment check passed.');
