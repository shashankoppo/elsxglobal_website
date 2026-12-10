# Transactional email & Guacamole access

## Auth emails (GoTrue)

Requires `SMTP_*` on the **auth** service.

| Event | When | Template |
|---|---|---|
| Signup OTP | `signUp` when autoconfirm is off | `auth-emails/confirmation.html` |
| Email sign-in OTP | Portal “Email me a sign-in code” | `auth-emails/magic-link.html` |
| Password reset | Forgot password | `auth-emails/recovery.html` |

Set `ENABLE_EMAIL_AUTOCONFIRM=false` once SMTP works, or signup will not send codes.

## App emails (Next.js)

Requires the same `SMTP_*` (preferred) or `RESEND_API_KEY` on the **app** service.
Implementation: `lib/mail/*` → `email_log`.

| Event id | Trigger | Recipient |
|---|---|---|
| `order_placed` | Checkout create (+ optional portal mail-event) | Customer |
| `payment_received` | `fulfillOrder` after atomic claim | Customer |
| `awaiting_credentials` | Manual fulfillment after payment | Customer |
| `invoice_issued` | Invoice row created in fulfillment | Customer |
| `admin_payment_alert` | Same claim moment | `OPS_ALERT_EMAIL` / support |
| `credentials_delivered` | Admin deliver-credentials / create-manual-service | Customer |
| `ticket_created` | `POST /api/portal/support` | Customer |
| `ticket_replied` | Admin reply-ticket | Customer |
| `contact_lead` | `POST /api/portal/contact` | `CONTACT.email.general` |
| `renewal_reminder` | Daily collector `/api/platform/notifications/collect` | Customer (prefs) |
| `offer_notice` | Admin `publish-offer` | Customer (prefs) |

## Notifications bus

Migration: `20261210100000_notifications_offers_reminders.sql`

| Piece | Path |
|---|---|
| Writers | `lib/notifications/*` |
| Portal UX | `/portal/notifications` + prefs API |
| Renewal cron | `POST /api/platform/notifications/collect` with `x-admin-secret` |
| Admin fan-out | Admin action `publish-offer` / `run-renewal-reminders` |

Coolify cron example (daily):

```bash
curl -X POST https://www.elsxglobal.com/api/platform/notifications/collect \
  -H "x-admin-secret: $ADMIN_SECRET"
```

## Guacamole

Guacamole is assumed already deployed on its own host.

| Env | Purpose |
|---|---|
| `GUACAMOLE_PUBLIC_URL` | Public base: `https://lab.elsxglobal.com/guacamole` |
| `GUACAMOLE_EMBED_ENABLED` | `true` only if you intentionally iframe sessions |

Portal path: `/portal/service/[id]/console`  
Admin delivery: set `web_console_url` and/or `guacamole_connection_id` on deliver-credentials.
Default UX is **link-out** (subdomain gateway), not iframe.
