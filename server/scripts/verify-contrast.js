/**
 * WCAG 2.1 Color Contrast Verification Script
 * Validates relative luminance and contrast ratios for all design tokens:
 * - Normal text (under 18pt or 14pt bold): >= 4.5:1 (WCAG AA)
 * - Large text (>= 18pt or 14pt bold): >= 3.0:1 (WCAG AA)
 * - UI components and graphical objects (borders, icons): >= 3.0:1 (WCAG AA)
 */

function hexToRgb(hex) {
  const cleanHex = hex.replace('#', '');
  const bigint = parseInt(cleanHex, 16);
  return {
    r: (bigint >> 16) & 255,
    g: (bigint >> 8) & 255,
    b: bigint & 255
  };
}

function getLuminance(r, g, b) {
  const [rs, gs, bs] = [r, g, b].map(c => {
    c = c / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * rs + 0.7152 * gs + 0.0722 * bs;
}

function getContrastRatio(hex1, hex2) {
  const rgb1 = hexToRgb(hex1);
  const rgb2 = hexToRgb(hex2);
  const lum1 = getLuminance(rgb1.r, rgb1.g, rgb1.b);
  const lum2 = getLuminance(rgb2.r, rgb2.g, rgb2.b);
  const brightest = Math.max(lum1, lum2);
  const darkest = Math.min(lum1, lum2);
  return (brightest + 0.05) / (darkest + 0.05);
}

const tokens = {
  bg: '#141414',
  surface: '#1a1a1a',
  surface2: '#222222',
  border: '#2f2f2f',
  borderStrong: '#7a7a7a',
  textPrimary: '#f5f5f5',
  textMuted: '#9ca3af',
  primaryGreen: '#10b981',
  primaryGreenHover: '#34d399',
  primaryButtonText: '#0b1f17',
  incomeGreen: '#4ade80',
  expenseRed: '#ef4444',
  expenseSmallText: '#f87171',
  savingsBlue: '#3b82f6',
  savingsSmallText: '#60a5fa',
  warningAmber: '#f59e0b'
};

const checks = [
  // Primary Text on Backgrounds
  { fg: tokens.textPrimary, bg: tokens.bg, min: 4.5, label: 'Primary text on background' },
  { fg: tokens.textPrimary, bg: tokens.surface, min: 4.5, label: 'Primary text on surface' },
  { fg: tokens.textPrimary, bg: tokens.surface2, min: 4.5, label: 'Primary text on surface-2' },

  // Muted Text on Backgrounds
  { fg: tokens.textMuted, bg: tokens.bg, min: 4.5, label: 'Muted text on background' },
  { fg: tokens.textMuted, bg: tokens.surface, min: 4.5, label: 'Muted text on surface' },
  { fg: tokens.textMuted, bg: tokens.surface2, min: 4.5, label: 'Muted text on surface-2' },

  // Primary Button (Green bg with dark text)
  { fg: tokens.primaryButtonText, bg: tokens.primaryGreen, min: 4.5, label: 'Primary button dark text on primary green' },

  // Semantic Colors on Surfaces
  { fg: tokens.incomeGreen, bg: tokens.surface, min: 4.5, label: 'Income green text on surface' },
  { fg: tokens.incomeGreen, bg: tokens.surface2, min: 4.5, label: 'Income green text on surface-2' },
  { fg: tokens.expenseSmallText, bg: tokens.surface2, min: 4.5, label: 'Expense small text (#f87171) on surface-2' },
  { fg: tokens.savingsSmallText, bg: tokens.surface2, min: 4.5, label: 'Savings small text (#60a5fa) on surface-2' },
  { fg: tokens.warningAmber, bg: tokens.surface, min: 4.5, label: 'Warning amber text on surface' },

  // UI Components & Borders
  { fg: tokens.borderStrong, bg: tokens.surface, min: 3.0, label: 'Strong border on surface (inputs/selects)' },
  { fg: tokens.borderStrong, bg: tokens.bg, min: 3.0, label: 'Strong border on background' },
  { fg: tokens.primaryGreen, bg: tokens.surface, min: 3.0, label: 'Primary green accent/icon on surface' }
];

let failed = 0;
console.log('=== WCAG 2.1 Contrast Ratio Verification ===\n');

checks.forEach(check => {
  const ratio = getContrastRatio(check.fg, check.bg);
  const passed = ratio >= check.min;
  const status = passed ? 'PASS' : 'FAIL';
  if (!passed) failed++;
  console.log(`[${status}] ${check.label}`);
  console.log(`       FG: ${check.fg}  BG: ${check.bg} | Ratio: ${ratio.toFixed(2)}:1 (Min: ${check.min}:1)\n`);
});

if (failed > 0) {
  console.error(`\nContrast check FAILED: ${failed} violations found.`);
  process.exit(1);
} else {
  console.log(`All ${checks.length} contrast checks PASSED successfully!`);
}
