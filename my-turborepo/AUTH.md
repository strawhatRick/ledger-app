# ConstructFin access rollout

Run these commands from `my-turborepo` with Node 24 and local PostgreSQL.
The API loads this directory's ignored `.env` without overriding exported variables.
Use a test database first. Back up the intended database and check its migration
history before deploying. The auth migration disables existing demo memberships.
It does not grant access based on a previous persona, move financial records,
or assign an owner to unmatched legacy project IDs. Review any unmatched rows
and pending drafts with the developer before switching databases.

## Configure

Keep the existing DATABASE_URL. Set WEB_ORIGIN to http://localhost:3000.
Set at least one of the following before inviting anyone:

- GOOGLE_CLIENT_ID: a Google web OAuth client ID with the exact web origin in
  Authorized JavaScript origins. Invite a Gmail or Google Workspace account.
  The API verifies the token and nonce, then identifies users by Google subject.
- MSG91_AUTH_KEY and MSG91_WIDGET_ID: server-only credentials for the
  [MSG91 OTP Widget API](https://docs.msg91.com/otp-widget). Configure SMS for
  Indian numbers, no invisible OTP or widget CAPTCHA, and confirm onboarding,
  sender eligibility and billing with the provider. Do not set either variable
  in a public web build. Test delivery with a consenting number before rollout.

For production, set NODE_ENV=production and serve both web and API over HTTPS
on the same site. Set WEB_ORIGIN to the exact frontend origin and set
NEXT_PUBLIC_API_BASE_URL in the web build environment (default http://localhost:4000).
Only the API process needs provider secrets. Restrict ingress and apply endpoint
limits at the proxy too. The API uses the direct socket IP, not untrusted forwarded
headers; behind a proxy the IP quota is shared unless trusted proxy handling is configured.

## First company and sign-in

```sh
npm install
npx prisma generate --schema packages/db/prisma/schema.prisma
npx prisma migrate deploy --schema packages/db/prisma/schema.prisma
npm run provision --workspace apps/api -- guava "Guava Construction Co." "First Owner" "replace-with-owner@gmail.com"
npm run dev
```

The provisioning command is for a trusted database operator only. Use a different
slug and company name for a new tenant. For an existing tenant the name and slug
must match. The last argument can instead be an Indian mobile number.
Open the private link printed by the command and verify the matching login.
Re-running before initial acceptance invalidates the prior link. An active
company cannot be bootstrapped again. Do not publish links, console output or secrets.

1. Open Users & Roles. Create a project if the company has none.
2. Invite a user by one verified contact. Choose a role per project, or have
   the Original Owner explicitly appoint another permanent Owner.
3. Share the invitation privately. Links expire in 48 hours and are single-use.
   They are not sent automatically. Revoke a lost invitation before regenerating.
4. Use Settings to verify a second login within five minutes of signing in.
   Google and SMS are alternatives, not two-factor authentication. Do not create
   separate accounts and expect automatic merging.
5. Edit staff assignments or suspend access from Users & Roles. Staff must sign
   in again after changes. Owners cannot be suspended, demoted or removed in the app.

## Posting policy

- Owner: all company projects, immediate writes, can decide either review queue.
- Accountant: assigned projects only. New manual ledger entries, standard customer
  receipts, GST settlements, vendor records/payments and stock receipts post directly.
  Reversals, manual payment allocations, GST declarations, invoice reconciliation
  and outgoing or adjusting stock movements require an Owner.
- Site Manager: new ledger entries and stock movements require one decision from
  either a project Approver or an Owner. No financial reports or master setup.
- Approver: assigned Site Manager submissions only. Cannot review Accountant
  changes, change the payload, or decide their own submission.

Reviewed POSTs return 202 and an approval ID. No posting occurs until accepted.
Rejections need a reason. Posted manual ledger entries are corrected via an offset,
not overwritten. Other edits to historical transactions are not exposed.
Requests need the HttpOnly session cookie, X-Tenant-Id and X-Project-Id; JSON
POSTs also require X-ConstructFin: 1. Admin endpoints use the company scope.
Session lifetime is eight hours. SMS reservations count against the budget even
on delivery failure: 60s cooldown, 3/15min and 5/24h per phone, 20/hour per IP,
and SMS_DAILY_CAP (default 25 per rolling 24 hours across the installation).
Five invalid verification attempts limit that number for the 30-minute window.

## Regression checks

Set DATABASE_URL to a **disposable** test database with a unique schema query
parameter starting with `auth_check_`. Deploy migrations there, then run
`npm run test`, `npm run check-types`, `npm run lint` and `npm run build`.
The access integration test only runs in that schema. It opens a loopback
server with injected providers, leaves synthetic finance data for inspection
and does not contact either provider. Never run a test server against production.
Live Google consent, SMS delivery and pricing are separate acceptance checks.
