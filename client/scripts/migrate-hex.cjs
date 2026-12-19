#!/usr/bin/env node
/**
 * Phase 6.1 — Comprehensive Hex Color Codemod
 * Replaces remaining UI hex literals with semantic CSS custom property tokens
 * defined in client/src/index.css @theme.
 */
'use strict';

const fs = require('fs');
const path = require('path');

const APPLY = process.argv.includes('--apply');
const SRC_DIR = path.resolve(__dirname, '../src');
const INDEX_CSS = path.resolve(SRC_DIR, 'index.css');
const THEME_JS = path.resolve(SRC_DIR, 'theme.js');
const CURRENCY_JS = path.resolve(SRC_DIR, 'utils/currency.js');

const REPLACEMENTS = [
  ['#10b981', 'var(--color-primary)'],
  ['#34d399', 'var(--color-primary-hover)'],
  ['#0b1f17', 'var(--color-primary-text)'],
  ['#141414', 'var(--color-bg)'],
  ['#1a1a1a', 'var(--color-surface)'],
  ['#1c1c1c', 'var(--color-surface-card)'],
  ['#222222', 'var(--color-surface-2)'],
  ['#2a2a2a', 'var(--color-surface-hover)'],
  ['#111111', 'var(--color-surface-nav)'],
  ['#0d0d0d', 'var(--color-surface-footer)'],
  ['#171717', 'var(--color-surface-subtle)'],
  ['#181818', 'var(--color-surface-card)'],
  ['#2f2f2f', 'var(--color-border)'],
  ['#262626', 'var(--color-border-subtle)'],
  ['#2e2e2e', 'var(--color-border-muted)'],
  ['#333333', 'var(--color-border-card)'],
  ['#7a7a7a', 'var(--color-border-strong)'],
  ['#f5f5f5', 'var(--color-text)'],
  ['#9ca3af', 'var(--color-text-muted)'],
  ['#808080', 'var(--color-text-muted)'],
  ['#6b7280', 'var(--color-text-subtle)'],
  ['#525252', 'var(--color-text-dim)'],
  ['#666666', 'var(--color-text-subtle)'],
  ['#4ade80', 'var(--color-income)'],
  ['#22c55e', 'var(--color-success)'],
  ['#142318', 'var(--color-success-bg)'],
  ['#141b16', 'var(--color-success-surface)'],
  ['#1e2e21', 'var(--color-success-bg)'],
  ['#203325', 'var(--color-success-bg)'],
  ['#ef4444', 'var(--color-expense)'],
  ['#dc2626', 'var(--color-expense-hover)'],
  ['#f87171', 'var(--color-expense-muted)'],
  ['#291414', 'var(--color-danger-bg)'],
  ['#241414', 'var(--color-danger-surface)'],
  ['#381a1a', 'var(--color-danger-border)'],
  ['#1a1313', 'var(--color-danger-surface)'],
  ['#3b82f6', 'var(--color-savings)'],
  ['#60a5fa', 'var(--color-savings-muted)'],
  ['#141d2e', 'var(--color-savings-bg)'],
  ['#121824', 'var(--color-savings-bg)'],
  ['#1a2538', 'var(--color-savings-bg)'],
  ['#1d2b42', 'var(--color-savings-bg)'],
  ['#f59e0b', 'var(--color-warning)'],
  ['#261f14', 'var(--color-warning-bg)'],
  ['#1b1712', 'var(--color-warning-bg)'],
  ['#2e2417', 'var(--color-warning-bg)'],
  ['#382b1d', 'var(--color-warning-bg)'],
  ['#383838', 'var(--color-border)'],
  ['#3d3d3d', 'var(--color-border)'],
  ['#64748b', 'var(--color-text-subtle)'],
  ['#d1d5db', 'var(--color-text-muted)'],
  ['#1e1b14', 'var(--color-warning-bg)'],
  ['#383020', 'var(--color-warning-bg)'],
  ['#201515', 'var(--color-danger-bg)'],
  ['#3d2020', 'var(--color-danger-border)'],
  ['#2a1414', 'var(--color-danger-bg)'],
  ['#2a1717', 'var(--color-danger-bg)'],
  ['#1a1515', 'var(--color-danger-surface)'],
  ['#141822', 'var(--color-savings-bg)'],
  ['#20293d', 'var(--color-savings-bg)'],
  ['#131d17', 'var(--color-success-bg)'],
  ['#203828', 'var(--color-success-bg)'],
  ['#141d18', 'var(--color-success-bg)'],
  ['#192b1f', 'var(--color-success-bg)'],
  ['#090a0f', 'var(--color-bg)'],
  ['#1f1629', 'var(--color-surface-card)'],
  ['#fca5a5', 'var(--color-expense-muted)'],
  ['#86efac', 'var(--color-income)'],
  ['#38bdf8', 'var(--color-savings-muted)'],
  ['#fff', 'var(--color-text)'],
];

function getFiles(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === 'tests') continue;
      results.push(...getFiles(full));
    } else if (/\.(jsx?|tsx?|css)$/.test(entry.name)) {
      if (full === INDEX_CSS || full === THEME_JS || full === CURRENCY_JS) continue;
      results.push(full);
    }
  }
  return results;
}

let totalFiles = 0;
let totalReplacements = 0;

for (const file of getFiles(SRC_DIR)) {
  let content = fs.readFileSync(file, 'utf8');
  let changed = false;
  let fileReplacements = 0;

  for (const [hex, cssVar] of REPLACEMENTS) {
    const pattern = new RegExp(hex + '(?![0-9a-fA-F])', 'gi');
    const newContent = content.replace(pattern, cssVar);
    if (newContent !== content) {
      fileReplacements += (content.match(pattern) || []).length;
      content = newContent;
      changed = true;
    }
  }

  if (changed) {
    totalFiles++;
    totalReplacements += fileReplacements;
    if (APPLY) fs.writeFileSync(file, content, 'utf8');
  }
}

console.log(`${APPLY ? 'Applied' : 'Dry run'}: ${totalReplacements} replacements across ${totalFiles} files.`);
