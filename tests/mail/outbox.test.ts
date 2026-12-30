import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { backoffMs, nextAttemptIso, suppressionBlocksMail } from '@/lib/mail/outbox';
import { mailIdempotencyKey } from '@/lib/mail/send';
import { sanitizeMailHtml } from '@/lib/mail/sanitize';
import { applyMailTemplateOverride } from '@/lib/mail/templateOverrides';
import { unsubscribeToken, verifyUnsubscribeToken } from '@/lib/mail/unsubscribe';

function read(rel: string) {
  return readFileSync(resolve(process.cwd(), rel), 'utf8');
}

describe('mail outbox retry schedule', () => {
  it('backs off from one minute toward a day', () => {
    expect(backoffMs(1)).toBe(60_000);
    expect(backoffMs(2)).toBe(5 * 60_000);
    expect(backoffMs(8)).toBe(24 * 60 * 60_000);
  });

  it('schedules the next attempt in the future', () => {
    const now = Date.parse('2026-12-23T12:00:00.000Z');
    expect(nextAttemptIso(1, now)).toBe('2026-12-23T12:01:00.000Z');
  });

  it('keeps missing transport queued and resets attempts on retry', () => {
    const src = read('lib/mail/outbox.ts');
    expect(src).toMatch(/status: 'queued'/);
    expect(src).toMatch(/attempts: 0/);
    expect(src).toMatch(/eq\('status', 'sending'\)/);
    expect(src).toMatch(/in\('status', \['queued', 'failed', 'skipped'\]\)/);
    expect(src).not.toMatch(/status: 'skipped',\s*last_error: 'No SMTP/);
  });
});

describe('mail idempotency and templates', () => {
  it('does not collapse distinct contact leads in the same hour', () => {
    const a = mailIdempotencyKey('contact_lead', { to: 'ops@example.com', email: 'a@example.com', message: 'Need hosting tonight' }, 'ops@example.com');
    const b = mailIdempotencyKey('contact_lead', { to: 'ops@example.com', email: 'b@example.com', message: 'Need a domain transfer' }, 'ops@example.com');
    expect(a).not.toBe(b);
  });

  it('strips script tags from staff HTML overrides', () => {
    expect(sanitizeMailHtml('<p>Hi</p><script>alert(1)</script>')).not.toMatch(/script/i);
    const rendered = applyMailTemplateOverride(
      { event_id: 'staff_notice', subject: 'Hello', body_html: '<p>Safe</p><script>alert(1)</script>', body_text: 'Safe' },
      { subject: 'Fallback', html: '<p>Fallback</p>', text: 'Fallback' },
      { to: 'user@example.com', subject: 'Hello', message: 'Safe' }
    );
    expect(rendered.html).toMatch(/Safe/);
    expect(rendered.html).not.toMatch(/<script/i);
  });

  it('round-trips a signed offer unsubscribe token', () => {
    process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-unsubscribe-secret-value';
    const token = unsubscribeToken('buyer@example.com');
    expect(token).toBeTruthy();
    expect(verifyUnsubscribeToken(String(token))).toBe('buyer@example.com');
    expect(verifyUnsubscribeToken('forged')).toBeNull();
  });

  it('lets billing and security mail through after an offer unsubscribe', () => {
    expect(suppressionBlocksMail('offer_unsubscribe', 'offer_notice')).toBe(true);
    expect(suppressionBlocksMail('offer_unsubscribe', 'credentials_delivered')).toBe(false);
    expect(suppressionBlocksMail('offer_unsubscribe', 'zt_otp')).toBe(false);
    expect(suppressionBlocksMail('manual', 'credentials_delivered')).toBe(true);
  });

  it('accepts one-click POST unsubscribe and does not generate recovery links', () => {
    expect(read('app/api/mail/unsubscribe/route.ts')).toMatch(/export async function POST/);
    expect(read('app/api/admin/route.ts')).not.toMatch(/generateLink/);
    expect(read('lib/mail/immediate.ts')).toMatch(/Zero Trust sign-in code/);
    expect(read('middleware.ts')).toMatch(/pathname.startsWith\('\/api\/platform'\)/);
  });
});
