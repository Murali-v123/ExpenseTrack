#!/usr/bin/env node
/**
 * CI Hardcoded Hex Color Guard (Phase 6.1)
 * Fails if unauthorized hardcoded hex colors (#...) appear in client/src
 * outside index.css (@theme token definitions) and documented chart palettes
 * in src/theme.js and src/utils/currency.js.
 */
'use strict';

const fs = require('fs');
const path = require('path');

const SRC_DIR = path.resolve(__dirname, '../src');
const ALLOWED_FILES = new Set([
  path.resolve(SRC_DIR, 'index.css'),
  path.resolve(SRC_DIR, 'theme.js'),
  path.resolve(SRC_DIR, 'utils/currency.js'),
]);

// Documented chart/category data-visualization hex tokens
const ALLOWED_CHART_HEXES = new Set([
  '#8b5cf6',
  '#06b6d4',
  '#14b8a6',
  '#ec4899',
  '#0ea5e9',
  '#f97316',
  '#eab308',
  '#10b981',
  '#ef4444',
  '#3b82f6',
  '#84cc16',
  '#a855f7',
]);

function walk(dir) {
  const files = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === 'tests') continue;
      files.push(...walk(full));
    } else if (/\.(jsx?|tsx?|css)$/.test(entry.name)) {
      files.push(full);
    }
  }
  return files;
}

const violations = [];
const hexRegex = /#[0-9a-fA-F]{3,8}\b/g;

for (const file of walk(SRC_DIR)) {
  if (ALLOWED_FILES.has(file)) continue;
  const content = fs.readFileSync(file, 'utf8');
  const lines = content.split(/\r?\n/);

  lines.forEach((line, idx) => {
    const matches = line.match(hexRegex);
    if (!matches) return;
    for (const m of matches) {
      if (!ALLOWED_CHART_HEXES.has(m.toLowerCase())) {
        violations.push(`${path.relative(SRC_DIR, file)}:${idx + 1} -> ${m}`);
      }
    }
  });
}

if (violations.length > 0) {
  console.error(`Found ${violations.length} unauthorized hardcoded hex color(s):`);
  violations.slice(0, 30).forEach((v) => console.error(`  ${v}`));
  process.exit(1);
}

console.log('[hex-check] All UI colors use semantic design tokens (0 unauthorized hex colors).');
