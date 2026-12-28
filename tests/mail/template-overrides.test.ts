import { describe, expect, it } from 'vitest';
import { applyMailTemplateOverride, interpolateMail } from '@/lib/mail/templateOverrides';

describe('mail template overrides', () => {
  it('interpolates placeholders and keeps the branded fallback when no override exists', () => {
    expect(interpolateMail('Quote {{quoteNumber}}', { quoteNumber: 'Q-9' }, false)).toBe('Quote Q-9');
    const fallback = { subject: 'Default', html: '<p>Default</p>', text: 'Default' };
    expect(applyMailTemplateOverride(null, fallback, { to: 'a@b.c' })).toEqual(fallback);
    const overridden = applyMailTemplateOverride(
      { event_id: 'quote_sent', subject: 'Quote {{quoteNumber}}', body_html: '<p>{{quoteNumber}}</p>', body_text: 'Quote {{quoteNumber}}' },
      fallback,
      { to: 'a@b.c', quoteNumber: 'Q-9' }
    );
    expect(overridden.subject).toBe('Quote Q-9');
    expect(overridden.text).toBe('Quote Q-9');
    expect(overridden.html).toContain('Q-9');
  });
});
