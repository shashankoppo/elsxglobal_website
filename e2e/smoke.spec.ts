import { test, expect } from '@playwright/test';

test.describe('public smoke', () => {
  test('health endpoint is healthy', async ({ request }) => {
    const res = await request.get('/api/health');
    expect(res.ok()).toBeTruthy();
    const body = await res.json();
    expect(body.status).toBe('healthy');
    expect(body.auth?.status).toBe('connected');
    expect(body.database?.status).toBe('connected');
  });

  test('auth health is JSON GoTrue', async ({ request }) => {
    const res = await request.get('/auth/v1/health');
    expect(res.ok()).toBeTruthy();
    expect(res.headers()['content-type'] || '').toContain('application/json');
    const body = await res.json();
    expect(body.name).toBe('GoTrue');
  });

  test('home and admin login render', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('body')).toBeVisible();

    await page.goto('/admin/login/');
    await expect(page.getByRole('heading', { name: /Admin Sign In/i })).toBeVisible();
  });
});
