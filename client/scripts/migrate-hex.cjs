#!/usr/bin/env node
/**
 * P13 — Hex Color Codemod
 *
 * Replaces raw hex color literals in JSX/JS/CSS with CSS custom property
 * references (var(--color-*)) so the design system stays in a single
 * source of truth: client/src/index.css @theme.
 *
 * Usage:
 *   node client/scripts/migrate-hex.js            # dry run (shows changes)
 *   node client/scripts/migrate-hex.js --apply    # write files
 *
 * The script operates only on client/src/**\/*.{jsx,js,css,ts,tsx}
 * It NEVER modifies index.css itself (the token source).
 * It NEVER modifies node_modules or dist.
 */

'use strict';

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const APPLY = process.argv.includes('--apply');
const SRC_DIR = path.resolve(__dirname, '../src');
const INDEX_CSS = path.resolve(SRC_DIR, 'index.css');

// Priority replacement map: hex → CSS variable
// Order matters: more specific (longer) patterns first.
const REPLACEMENTS = [
  // Primary brand
  ['#10b981', 'var(--color-primary)'],
  ['#34d399', 'var(--color-primary-hover)'],
  ['#0b1f17', 'var(--color-primary-text)'],
  // Background layers
  ['#141414', 'var(--color-bg)'],
  ['#1a1a1a', 'var(--color-surface)'],
  ['#222222', 'var(--color-surface-2)'],
  // Borders
  ['#2f2f2f', 'var(--color-border)'],
  ['#7a7a7a', 'var(--color-border-strong)'],
  // Text
  ['#f5f5f5', 'var(--color-text)'],
  ['#9ca3af', 'var(--color-text-muted)'],
  // Financial colors
  ['#4ade80', 'var(--color-income)'],
  ['#ef4444', 'var(--color-expense)'],
  ['#f87171', 'var(--color-expense-muted)'],
  ['#3b82f6', 'var(--color-savings)'],
  ['#60a5fa', 'var(--color-savings-muted)'],
  ['#f59e0b', 'var(--color-warning)'],
];

// Extra aliases that map to the same tokens
const ALIASES = [
  ['#808080', 'var(--color-text-muted)'],   // close to #9ca3af
];

const ALL_REPLACEMENTS = [...REPLACEMENTS, ...ALIASES];

function getFiles(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === 'dist') continue;
      results.push(...getFiles(full));
    } else if (/\.(jsx?|tsx?|css)$/.test(entry.name)) {
      if (full === INDEX_CSS) continue; // skip token source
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

  for (const [hex, cssVar] of ALL_REPLACEMENTS) {
    // Don't replace if already wrapped in var() (idempotency)
    // Also skip replacing a hex that is part of a longer hex (e.g. #10b981 inside #10b9810)
    const pattern = new RegExp(hex.replace('#', '#') + '(?![0-9a-fA-F])', 'gi');
    const newContent = content.replace(pattern, cssVar);
    if (newContent !== content) {
      const count = (content.match(pattern) || []).length;
      fileReplacements += count;
      content = newContent;
      changed = true;
    }
  }

  if (changed) {
    totalFiles++;
    totalReplacements += fileReplacements;
    const rel = path.relative(path.resolve(__dirname, '../..'), file);
    console.log(`  ${APPLY ? 'WRITE' : 'WOULD'} ${rel}  (+${fileReplacements} replacements)`);
    if (APPLY) fs.writeFileSync(file, content, 'utf8');
  }
}

console.log(`\n${APPLY ? 'Applied' : 'Dry run'}: ${totalReplacements} replacements across ${totalFiles} files.`);
if (!APPLY) {
  console.log('Run with --apply to write changes.');
}
