import { test, expect } from '@playwright/test';

const email = process.env.E2E_ADMIN_EMAIL || 'admin@elsxglobal.com';
const password = process.env.E2E_ADMIN_PASSWORD || 'Admin@2026!';

test.describe('admin session', () => {
  test('password grant returns JSON tokens', async ({ request }) => {
    const res = await request.post('/auth/v1/token?grant_type=password', {
      data: { email, password },
      headers: {
        'Content-Type': 'application/json',
        apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'eyJ',
      },
    });
    expect(res.status(), await res.text()).toBe(200);
    const body = await res.json();
    expect(body.access_token).toBeTruthy();
    expect(body.user?.email).toBe(email);
    expect(body.user?.app_metadata?.role).toBe('superadmin');
  });

  test('UI login reaches overview and stays signed in', async ({ page }) => {
    await page.goto('/admin/login/');
    await page.locator('#admin-email, input[type="email"]').first().fill(email);
    await page.locator('#admin-password, input[type="password"]').first().fill(password);
    await page.getByRole('button', { name: /sign in/i }).click();

    await expect(page).toHaveURL(/\/admin\/overview\/?/, { timeout: 30_000 });
    await expect(page.getByText(email)).toBeVisible();

    // Session must survive > few seconds (regression for instant logout)
    await page.waitForTimeout(8_000);
    await expect(page).toHaveURL(/\/admin\/overview\/?/ );
    await expect(page.getByRole('button', { name: /sign out/i })).toBeVisible();

    await page.goto('/admin/orders/');
    await expect(page).toHaveURL(/\/admin\/orders\/?/ );
    await expect(page.getByRole('heading', { name: /Orders/i })).toBeVisible();

    // Space navigations — Auth gateway rate-limits shared app-container IP.
    for (const path of ['/admin/settings-site/', '/admin/billing/', '/admin/users/']) {
      await page.waitForTimeout(1200);
      await page.goto(path, { waitUntil: 'domcontentloaded' });
      if (page.url().includes('/admin/login')) {
        await page.waitForTimeout(2000);
        await page.goto(path, { waitUntil: 'domcontentloaded' });
      }
      await expect(page, `stayed authed on ${path}`).not.toHaveURL(/\/admin\/login/);
      await expect(page.getByRole('button', { name: /sign out/i })).toBeVisible();
    }
  });
});
