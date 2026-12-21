# SMS setup (payment received)

The app sends a one-way "payment received" SMS to the tenant whenever a payment becomes
`CONFIRMED` (admin marks it received, an admin approves a tenant claim, or the online payment
webhook confirms it). Messages are sent from your own SIM through the open-source
[SMS Gateway for Android](https://github.com/capcom6/android-sms-gateway) app running in
**Cloud Server** mode.

An SMS failure never fails or rolls back a payment. The payment is committed first; the SMS is
written to `SmsLog` afterwards and retried by cron.

## How it fits together

| Layer | File |
| --- | --- |
| Provider interface + Android/Mock providers | `src/integrations/sms/provider.ts` |
| Model (`SmsLog`) | `src/modules/sms/model.ts` |
| Phone normalization (E.164) | `src/modules/sms/phone.ts` |
| Template rendering + character counter | `src/modules/sms/template.ts` |
| Retry/backoff rules | `src/modules/sms/retry.ts` |
| Webhook verification + event mapping | `src/modules/sms/webhook.ts` |
| Repository | `src/modules/sms/repository.ts` |
| Service (enqueue, send, retry, resend, settings) | `src/modules/sms/service.ts` |
| Admin actions | `src/modules/sms/actions.ts` |
| Admin UI | `/admin/sms`, `/admin/settings`, `/admin/payments` |
| Webhook route | `POST /api/webhooks/sms` |
| Retry cron | `GET|POST /api/cron/sms-retry` |

`SmsLog` statuses: `QUEUED` → `SENDING` → `SENT` → `DELIVERED`, or `FAILED`.
A unique index on `(relatedType, relatedId)` guarantees at most one payment SMS per payment.

## 1. Prepare the phone

Use a dedicated Android phone with an active SIM that has an SMS bundle. The SIM's number is the
sender of the payment SMS.

1. Install the **SMS Gateway for Android** app from
   <https://github.com/capcom6/android-sms-gateway/releases/latest>.
2. Open the app and sign in / create the gateway account (Cloud Server mode).
3. On the app **Home** tab, copy the **username** and **password** shown there. These are the
   `SMS_GATEWAY_USER` / `SMS_GATEWAY_PASS` values.
4. Grant the SMS permissions the app requests.
5. **Disable battery optimization** for the app (Android Settings → Apps → SMS Gateway →
   Battery → Unrestricted). On Xiaomi/Samsung/Oppo/Vivo also allow "Auto-start" and disable
   "Put app to sleep" if those settings exist.
6. **Keep the phone plugged in** and connected to stable Wi-Fi or mobile data. A phone that
   sleeps or loses connectivity stops pulling the gateway queue.
7. Do not swipe the app away or force-stop it. Pin it in the recent-apps view if your Android
   skin supports that.
8. In the app, set a **webhook signing key** (Settings → Webhooks → Signing key). Use the same
   value as `SMS_WEBHOOK_SECRET`.
9. Check the app's message rate limits/delays (Settings → Messages). Bangladeshi carriers are
   strict about SMS bursts; keep a small delay between messages.

> Tip: keep the phone on a UPS or a charger that stays powered. The "no successful SMS for X
> hours" warning in admin settings is there to catch outages.

## 2. Environment variables

Add these to `.env.local` (and to your deployment platform). All credentials are server-side
only; never prefix them with `NEXT_PUBLIC_`.

| Variable | Required | Purpose |
| --- | --- | --- |
| `SMS_PROVIDER` | yes | `android` for the real gateway, `mock` for development/tests. |
| `SMS_GATEWAY_URL` | yes | `https://api.sms-gate.app/3rdparty/v1` (Cloud Server). |
| `SMS_GATEWAY_USER` | for android | Username from the app Home tab. |
| `SMS_GATEWAY_PASS` | for android | Password from the app Home tab. |
| `SMS_WEBHOOK_SECRET` | yes (webhooks) | Signing key from Settings → Webhooks, or a long random token. |
| `CRON_SECRET` | yes (cron) | Bearer secret for `/api/cron/sms-retry`. |
| `SMS_MAX_ATTEMPTS` | no | Retry budget (default `4`). |
| `APP_URL` | yes | Public app URL used when registering the webhook (`${APP_URL}/api/webhooks/sms`). |

Example:

```env
SMS_PROVIDER=android
SMS_GATEWAY_URL=https://api.sms-gate.app/3rdparty/v1
SMS_GATEWAY_USER=your-gateway-user
SMS_GATEWAY_PASS=your-gateway-password
SMS_WEBHOOK_SECRET=long-random-webhook-secret
CRON_SECRET=long-random-cron-secret
SMS_MAX_ATTEMPTS=4
APP_URL=https://rent.example.com
```

For local development use `SMS_PROVIDER=mock`; the mock provider "sends" successfully and
writes normal `SmsLog` rows with `mock-...` gateway ids.

## 3. Register webhooks

Webhooks keep each SMS log's delivery state accurate (`sms:sent`, `sms:delivered`,
`sms:failed`, `sms:cancelled`).

### From the admin UI

Go to **Admin → Settings → Payment SMS → Register webhooks**. This calls
`POST {SMS_GATEWAY_URL}/webhooks` once per event with the app URL. It requires the gateway
credentials and `APP_URL`.

### Manually (curl)

```bash
for event in sms:sent sms:delivered sms:failed sms:cancelled; do
  curl -X POST -u "$SMS_GATEWAY_USER:$SMS_GATEWAY_PASS" \
    -H "Content-Type: application/json" \
    -d "{\"url\":\"https://your-domain.example/api/webhooks/sms\",\"event\":\"$event\"}" \
    https://api.sms-gate.app/3rdparty/v1/webhooks
done
```

List registered webhooks:

```bash
curl -u "$SMS_GATEWAY_USER:$SMS_GATEWAY_PASS" https://api.sms-gate.app/3rdparty/v1/webhooks
```

### Webhook verification

The gateway sends `X-Signature` (hex) and `X-Timestamp` (Unix seconds):

```
X-Signature = HMAC-SHA256(SMS_WEBHOOK_SECRET, rawBody + X-Timestamp)
```

The route compares it in constant time. As a fallback for testing, a shared token is accepted
via `x-webhook-secret` header or `?token=`. The handler is idempotent and never downgrades a
`DELIVERED` message back to `SENT`/`FAILED`.

## 4. Cron for retries

Retries use the backoff ladder **1m → 5m → 15m → 1h**, up to `SMS_MAX_ATTEMPTS`. After the last
failure the log is marked `FAILED` and admins get an in-app notification.

The cron route also resets rows stuck in `SENDING` for more than 10 minutes (crashed worker) back
to `QUEUED`.

```
GET /api/cron/sms-retry
Authorization: Bearer <CRON_SECRET>
```

Run it every minute or every 5 minutes.

**Vercel** (`vercel.json`):

```json
{
  "crons": [
    { "path": "/api/cron/sms-retry", "schedule": "* * * * *" }
  ]
}
```

Vercel Cron cannot add custom headers on all plans; if yours cannot send the bearer secret, use an
external scheduler instead.

**External scheduler (cron-job.org, GitHub Actions, server crontab):**

```bash
curl -fsS -H "Authorization: Bearer $CRON_SECRET" https://your-domain.example/api/cron/sms-retry
```

On a VPS:

```cron
* * * * * curl -fsS -H "Authorization: Bearer $CRON_SECRET" https://your-domain.example/api/cron/sms-retry >/dev/null
```

Response example:

```json
{ "ok": true, "reset": 0, "processed": 3, "sent": 2, "retried": 1, "failed": 0, "skipped": 0 }
```

## 5. Template and character counter

Edit the template in **Admin → Settings → Payment SMS**. Available placeholders:

| Placeholder | Value |
| --- | --- |
| `{{tenantName}}` | Tenant profile full name |
| `{{amount}}` | Payment amount, formatted with the org currency |
| `{{month}}` | Invoice period, or the payment month |
| `{{unit}}` | Apartment unit code |
| `{{receiptNo}}` | Payment receipt number |
| `{{orgName}}` | Organization name from settings |

The counter follows the simple per-part rule: **English 160 characters per part, Bangla 70**.
Any Bangla character switches the message to the 70-character (UCS-2) budget. Long messages are
split by the gateway, so each extra part costs another SMS.

## 6. Verify

1. Set `SMS_PROVIDER=mock` and confirm a payment: a `SmsLog` row appears and `/admin/sms` shows
   it as `SENT`/`DELIVERED` (mock ids have no delivery webhook, so `SENT` is expected).
2. Switch to `SMS_PROVIDER=android`, restart the app, and press **Send test SMS** in settings with
   your own number. Check the phone's SMS app.
3. Confirm a small payment and watch `/admin/sms`: `QUEUED` → `SENDING` → `SENT` →
   `DELIVERED` (the last step needs webhooks).
4. Turn the phone's data off and confirm a payment. It should still be recorded; the SMS row
   should retry with backoff and eventually show `FAILED` plus an admin notification.
5. Run the cron manually with curl and confirm the counters.

## 7. Troubleshooting

| Symptom | Likely cause / fix |
| --- | --- |
| `FAILED` with "Invalid phone number" | Tenant phone is not a valid mobile number. Fix it in the tenant profile; it is not retried. |
| `FAILED` with HTTP 401 | `SMS_GATEWAY_USER` / `SMS_GATEWAY_PASS` are wrong or rotated. |
| `FAILED` with HTTP 5xx / timeout | Gateway or phone offline. Cron retries until the budget is exhausted. |
| Stuck in `SENDING` | Worker crashed mid-send; cron resets it after 10 minutes. |
| `SENT` but never `DELIVERED` | Webhooks not registered, wrong signing key, or carrier has no delivery report. |
| Warning "No SMS sent successfully for X hours" | Phone offline, out of balance, battery optimization re-enabled, or app killed. |
| Messages arrive hours late | Phone asleep or rate-limited. Disable battery optimization, keep it plugged in, check the app's delays/limits. |
| Duplicate SMS for one payment | Should be impossible: unique `(relatedType, relatedId)` index. Check that the index exists on the `smslogs` collection. |
