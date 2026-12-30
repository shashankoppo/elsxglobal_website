# Transactional email & Guacamole access

## Auth emails (GoTrue)

Requires `SMTP_*` on the **auth** service.

| Event | When | Template |
|---|---|---|
| Signup OTP | `signUp` when autoconfirm is off | `auth-emails/confirmation.html` |
| Email sign-in OTP | Portal “Email me a sign-in code” | `auth-emails/magic-link.html` |
| Password reset | Forgot password, or admin `send-password-reset` via GoTrue `/recover` | `auth-emails/recovery.html` |

Set `ENABLE_EMAIL_AUTOCONFIRM=false` once SMTP works, or signup will not send codes.

Admin password reset does not return the raw recovery link. Auth SMTP must be able to deliver.

## App emails (Next.js)

Requires the same `SMTP_*` (preferred) or `RESEND_API_KEY` on the **app** service.
Implementation: `lib/mail/*` → `mail_outbox` then `email_log`.

If transport is missing, rows stay `queued` and the drain retries. Staff retry resets attempts. Stuck `sending` rows older than 10 minutes are reclaimed.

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
| `ticket_csat` | Ticket resolved | Customer |
| `contact_lead` | `POST /api/portal/contact` (rate limited) | `CONTACT.email.general` |
| `renewal_reminder` | Daily collector `/api/platform/notifications/collect` | Customer (prefs) |
| `offer_notice` | Admin `publish-offer` | Customer (prefs; List-Unsubscribe) |
| `org_invite` | Portal or admin org invite | Invitee |
| `reseller_invite` | Reseller customer invite | Invitee |
| `deal_room_invite` | Deal room invite | Invitee (token not stored in mail log) |
| `quote_sent` | Staff sends a sales quote | Customer |
| `account_onboarded` | Master onboarding desk | Customer |
| `onion_request_update` | Onion hostname recorded or failed | Customer |
| `staff_notice` | Admin compose desk | Named recipient |

Zero-trust sign-in codes send immediately. The code is omitted from `email_log` and never written to `mail_outbox`.

Offer mail includes a signed unsubscribe link at `/api/mail/unsubscribe/` (GET for the human link, POST for one-click). Reason `offer_unsubscribe` blocks `offer_notice` only. Staff or bounce suppressions still block every template, including security codes.

## Notifications bus

Migration: `20261210100000_notifications_offers_reminders.sql`

| Piece | Path |
|---|---|
| Writers | `lib/notifications/*` |
| Portal UX | `/portal/notifications` + prefs API |
| Renewal cron | `POST /api/platform/notifications/collect` with `x-admin-secret` |
| Mail drain | `POST /api/platform/mail/drain` every 5 minutes |
| Admin fan-out | Admin action `publish-offer` / `run-renewal-reminders` (also drains the outbox) |

Host cron reads `ADMIN_SECRET` from the environment or `/opt/elsxglobal/.cron-env` written by `scripts/cron-setup.sh`.

```bash
curl -X POST https://www.elsxglobal.com/api/platform/notifications/collect \
  -H "x-admin-secret: $ADMIN_SECRET"
curl -X POST https://www.elsxglobal.com/api/platform/mail/drain \
  -H "x-admin-secret: $ADMIN_SECRET"
```

## Guacamole

Guacamole is assumed already deployed on its own host.

| Env | Purpose |
|---|---|
| `GUACAMOLE_PUBLIC_URL` | Public base: `https://lab.elsxglobal.com/guacamole` |
| `GUACAMOLE_EMBED_ENABLED` | `true` only if you intentionally iframe sessions |
