import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { smsConfigured, webPushConfigured } from '@/lib/notifications/push';

function read(rel: string) {
  return readFileSync(resolve(process.cwd(), rel), 'utf8');
}

describe('analytics and notifications desk completeness', () => {
  it('keeps analytics, usage, and notification desks wired with leaf flows and recoverable states', () => {
    const analytics = read('app/(portal)/portal/analytics/analytics-desk.tsx');
    const usage = read('app/(portal)/portal/usage/usage-desk.tsx');
    const notifications = read('app/(portal)/portal/notifications/notifications-desk.tsx');

    expect(read('app/(portal)/portal/analytics/page.tsx')).toMatch(/AnalyticsDesk/);
    expect(read('app/(portal)/portal/analytics/[leaf]/page.tsx')).toMatch(/AnalyticsDesk/);
    expect(read('app/(portal)/portal/usage/page.tsx')).toMatch(/UsageDesk/);
    expect(read('app/(portal)/portal/usage/[leaf]/page.tsx')).toMatch(/UsageDesk/);
    expect(read('app/(portal)/portal/notifications/page.tsx')).toMatch(/could not be loaded/);
    expect(read('app/(portal)/portal/notifications/[leaf]/page.tsx')).toMatch(/NotificationsDesk/);

    expect(analytics).toMatch(/since_hours/);
    expect(analytics).toMatch(/7 days/);
    expect(analytics).toMatch(/Loading analytics sites/);
    expect(analytics).toMatch(/could not be loaded/);
    expect(analytics).toMatch(/No stored events in this window/);
    expect(analytics).toMatch(/CONTACT/);

    expect(usage).toMatch(/PayInvoiceButton/);
    expect(usage).toMatch(/Loading stored meter rows/);
    expect(usage).toMatch(/Usage could not be loaded/);
    expect(usage).toMatch(/No metered usage in this window/);
    expect(usage).toMatch(/\/portal\/usage\/records/);

    expect(notifications).toMatch(/could not be loaded/);
    expect(notifications).toMatch(/Loading stored notifications/);
    expect(notifications).toMatch(/No notifications/);
    expect(notifications).toMatch(/unavailable/);
    expect(notifications).toMatch(/smsConfigured/);
    expect(notifications).toMatch(/pushConfigured/);
    expect(notifications).toMatch(/Mark unread/);
    expect(notifications).toMatch(/\/portal\/notifications\/preferences/);
    expect(notifications).toMatch(/Loading stored preferences/);
    expect(notifications).toMatch(/query/);
    expect(notifications).toMatch(/CONTACT/);
  });

  it('uses getUser on owned notification APIs and reports unconfigured channels honestly', () => {
    expect(read('app/api/portal/notifications/route.ts')).toMatch(/getUser\(\)/);
    expect(read('app/api/portal/notification-preferences/route.ts')).toMatch(/getUser\(\)/);
    expect(read('app/api/portal/alerts/route.ts')).toMatch(/getUser\(\)/);
    expect(read('app/api/portal/usage/explorer/route.ts')).toMatch(/getUser\(\)/);
    expect(read('app/api/v1/analytics/sites/route.ts')).toMatch(/getUser\(\)/);
    expect(read('app/api/v1/analytics/query/route.ts')).toMatch(/getUser\(\)/);
    expect(read('app/api/portal/notifications/route.ts')).toMatch(/read: nextRead/);
    expect(read('app/api/portal/alerts/route.ts')).toMatch(/deskDelete/);
    expect(read('app/api/portal/notification-preferences/route.ts')).toMatch(/smsConfigured/);
    expect(read('app/api/portal/push/route.ts')).toMatch(/smsConfigured/);
    expect(read('app/api/portal/push/route.ts')).not.toMatch(/VAPID_PRIVATE_KEY/);
  });

  it('does not invent push or SMS configuration from empty env', () => {
    const prev = {
      vapidPublic: process.env.VAPID_PUBLIC_KEY,
      vapidPrivate: process.env.VAPID_PRIVATE_KEY,
      vapidSubject: process.env.VAPID_SUBJECT,
      sid: process.env.TWILIO_ACCOUNT_SID,
      token: process.env.TWILIO_AUTH_TOKEN,
      from: process.env.TWILIO_FROM_NUMBER,
    };
    delete process.env.VAPID_PUBLIC_KEY;
    delete process.env.VAPID_PRIVATE_KEY;
    delete process.env.VAPID_SUBJECT;
    delete process.env.TWILIO_ACCOUNT_SID;
    delete process.env.TWILIO_AUTH_TOKEN;
    delete process.env.TWILIO_FROM_NUMBER;
    expect(webPushConfigured()).toBe(false);
    expect(smsConfigured()).toBe(false);
    if (prev.vapidPublic) process.env.VAPID_PUBLIC_KEY = prev.vapidPublic;
    if (prev.vapidPrivate) process.env.VAPID_PRIVATE_KEY = prev.vapidPrivate;
    if (prev.vapidSubject) process.env.VAPID_SUBJECT = prev.vapidSubject;
    if (prev.sid) process.env.TWILIO_ACCOUNT_SID = prev.sid;
    if (prev.token) process.env.TWILIO_AUTH_TOKEN = prev.token;
    if (prev.from) process.env.TWILIO_FROM_NUMBER = prev.from;
  });
});
