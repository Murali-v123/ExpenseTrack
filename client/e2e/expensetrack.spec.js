import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import path from 'path';
import fs from 'fs';

const SCREENSHOTS_DIR = path.resolve(process.cwd(), '../docs/screenshots');

test.describe('Phase 4.2, 4.3, 6.4 & 6.5 — Complete E2E User Journey, Axe Accessibility & 12 Screenshots', () => {
  test.beforeAll(() => {
    fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });
  });

  test('executes full user journey, verifies persistence, runs axe-core & captures 12 screenshots (375px & 1440px)', async ({ page }) => {
    const email = `e2e_${Date.now()}@example.com`;
    const password = 'E2ePassword123!';

    // 1. Login screenshots (1440px & 375px) + axe check on /login
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/login');
    await expect(page.getByRole('button', { name: /sign in/i })).toBeVisible();
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, 'login_desktop_1440px.png'), fullPage: true });

    const loginAxe = await new AxeBuilder({ page }).disableRules(['color-contrast']).analyze();
    const loginCritical = loginAxe.violations.filter((v) => v.impact === 'critical');
    expect(loginCritical).toEqual([]);

    await page.setViewportSize({ width: 375, height: 812 });
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, 'login_mobile_375px.png'), fullPage: true });
    const loginOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(loginOverflow).toBe(false);

    // 2. Open registration & register new test account
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/register');
    await page.getByPlaceholder('e.g. Alex Miller').fill('Playwright User');
    await page.getByPlaceholder('name@example.com').fill(email);
    const pwInputs = page.getByPlaceholder('••••••••');
    await pwInputs.nth(0).fill(password);
    await pwInputs.nth(1).fill(password);
    await page.getByRole('button', { name: /create account/i }).click();

    // 3. Dashboard loads
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByText(/available balance/i)).toBeVisible();

    // 4. Add Income transaction (₹50,000)
    await page.goto('/income');
    await page.getByRole('button', { name: /add income/i }).first().click();
    await page.getByPlaceholder(/salary|title|freelance/i).first().fill('Monthly Salary');
    await page.getByPlaceholder('0.00').fill('50000');
    await page.getByRole('button', { name: /add income$/i }).last().click();
    await expect(page.getByText('Monthly Salary').first()).toBeVisible();

    // 5. Add Expense transaction (₹1,500)
    await page.goto('/expenses');
    await page.getByRole('button', { name: /add expense/i }).first().click();
    await page.getByPlaceholder(/e\.g\.|coffee|title/i).first().fill('E2E Weekly Groceries');
    await page.getByPlaceholder('0.00').fill('1500');
    await page.getByRole('button', { name: /add expense$/i }).last().click();
    await expect(page.getByText('E2E Weekly Groceries').first()).toBeVisible();

    // 6. Verify Dashboard totals (50000 - 1500 = 48,500) + capture Dashboard screenshots
    await page.goto('/');
    await expect(page.getByText(/48,500/).first()).toBeVisible();
    await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, 'dashboard_desktop_1440px.png'), fullPage: true });
    await page.setViewportSize({ width: 375, height: 812 });
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, 'dashboard_mobile_375px.png'), fullPage: true });
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);

    // 7. Expenses screenshots (1440px & 375px)
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/expenses');
    await expect(page.getByText('E2E Weekly Groceries').first()).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, 'expenses_desktop_1440px.png'), fullPage: true });
    await page.setViewportSize({ width: 375, height: 812 });
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, 'expenses_mobile_375px.png'), fullPage: true });
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);

    // 8. Navigate to Savings & add deposit (₹10,000) + verify savings totals + screenshots
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/savings');
    await page.getByRole('button', { name: 'Add Savings', exact: true }).click();
    await page.getByPlaceholder('0.00').fill('10000');
    await page.locator('form button[type="submit"]').click();
    await expect(page.getByText(/10,000/).first()).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, 'savings_desktop_1440px.png'), fullPage: true });
    await page.setViewportSize({ width: 375, height: 812 });
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, 'savings_mobile_375px.png'), fullPage: true });
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);

    // 9. Analytics screenshots (1440px & 375px)
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/analytics');
    await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, 'analytics_desktop_1440px.png'), fullPage: true });
    await page.setViewportSize({ width: 375, height: 812 });
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, 'analytics_mobile_375px.png'), fullPage: true });
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);

    // 10. Settings screenshots (1440px & 375px) + axe check
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/settings');
    await expect(page.getByText(/Profile & Currency/i)).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, 'settings_desktop_1440px.png'), fullPage: true });
    const settingsAxe = await new AxeBuilder({ page }).disableRules(['color-contrast']).analyze();
    expect(settingsAxe.violations.filter((v) => v.impact === 'critical')).toEqual([]);
    await page.setViewportSize({ width: 375, height: 812 });
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, 'settings_mobile_375px.png'), fullPage: true });
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);

    // 11. Log out -> Log in again -> Verify persistence
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByRole('button', { name: /sign out/i }).first().click();
    await expect(page).toHaveURL(/\/login/);

    await page.getByPlaceholder('name@example.com').fill(email);
    await page.getByPlaceholder('••••••••').fill(password);
    await page.getByRole('button', { name: /sign in/i }).click();

    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByText(/48,500/).first()).toBeVisible();
    await expect(page.getByText(/10,000/).first()).toBeVisible();
  });
});
