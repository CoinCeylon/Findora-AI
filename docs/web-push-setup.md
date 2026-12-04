# Findora Web Push setup

Web Push delivers new order and service-request alerts to approved store/service-provider accounts when the site is closed. The existing PWA service worker handles notifications; all VAPID signing and database access stay on the server.

The deployed site must use HTTPS (localhost is suitable for development), and each device/browser must grant notification permission. Delivery still depends on the browser/OS push service and network connectivity.

## Required setup

1. Apply `supabase/migrations/20261117040000_web_push_notifications.sql` to the same Supabase project used by the app.
2. Generate a VAPID key pair with `npx web-push generate-vapid-keys` (or `pnpm exec web-push generate-vapid-keys` after dependencies are installed).
3. Set these server environment variables in the deployment secret settings:
   - `VAPID_SUBJECT=mailto:<a monitored administrator email>`
   - `VAPID_PUBLIC_KEY=<generated public key>`
   - `VAPID_PRIVATE_KEY=<generated private key>`
4. Deploy/restart the app, sign into an approved provider/admin account, and select **Enable notifications** in its dashboard. Allow the browser prompt, then use **Test** to confirm delivery.

Never add the VAPID private key to a `VITE_*` variable or commit real keys. If permission was previously blocked, re-enable notifications in the browser/site settings. iPhone/iPad users must install the PWA to the Home Screen and launch that installed app before subscribing.

## Behavior and privacy

- New retail orders notify the verified owner of the selected store.
- New service requests notify the verified owner of the selected provider.
- Notifications contain a short generic message and open the appropriate admin view; customer contact details, order line items, and private request notes are not included.
- A notification delivery failure never rolls back a successfully saved order or booking. The durable queue retries temporary provider failures and removes expired browser subscriptions.
- Browser users cannot read or modify subscription/outbox tables directly. Authenticated server endpoints verify the session and trusted approval status.
