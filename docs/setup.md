# Installing toylogixcld from scratch

Use a NEW empty Supabase project or a dedicated local stack. Do not link this
directory to the original ToyLogix project. No production credentials or data
are needed. The first migration contains the complete base application tables.

## 1. Install dependencies

Node.js >=22.6 and npm are required. Run all commands in the toylogixcld directory.

```powershell
npm ci
Copy-Item .env.example .env.local
```

## 2. Create the database

### Local development

Install Supabase CLI 3.6.0 (the validated version) and a Docker-compatible runtime using the
[Supabase instructions](https://supabase.com/docs/guides/local-development).
The included config uses project ID toylogixcld and ports 55320-55324 to keep
this stack separate from other local projects. From this directory:

```powershell
supabase start
supabase migration up --local
supabase status
```

The CLI applies migrations in filename order, including the fresh-install
baseline. Use Studio at http://127.0.0.1:55323 and the local email inbox at
http://127.0.0.1:55324. Never run reset against a database containing wanted data.

### New hosted project

Create an empty project in Supabase. Run `npm run db:bundle`, then paste
`supabase/install.sql` into its SQL Editor and run it. This generated file applies
every migration in filename order; do not also run those migrations separately. No legacy tables, users or extensions
such as pg_cron are prerequisites. Do not run `tests/fixtures` in Supabase.
Alternatively use the CLI to link to that new project and push the migrations.
Check the new project's identity before linking.

## 3. Environment and authentication

Fill `.env.local` using this new project's API settings (or `supabase status`):

| Setting | Value |
| --- | --- |
| NEXT_PUBLIC_SUPABASE_URL | New project URL; locally http://127.0.0.1:55321 |
| NEXT_PUBLIC_SUPABASE_ANON_KEY | Publishable key or legacy anon JWT |
| NEXT_PUBLIC_ACCOUNT_HARDENING_ENABLED | true; all hardening migrations are included |
| SUPABASE_SERVICE_ROLE_KEY | Server-only secret key/service-role credential |
| AUTH_RATE_LIMIT_SECRET | Random secret of at least 32 characters |
| AUTH_SITE_URL | http://localhost:3001, or exact deployed origin |

Generate a rate limit secret with:

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Keep secrets in `.env.local` and hosting secret settings. Never commit them or
put them in public-prefixed settings. `.env.example` contains no credentials.
Set Auth Site URL to the application's exact origin and allow `/login`,
`/email-confirmed`, and `/update-password` redirects on that origin. Enable email
signups and confirmations; preserve `{{ .ConfirmationURL }}` in email templates.
Hosted delivery needs configured SMTP. Enable TOTP enrollment and verification.

## 4. Bootstrap the first administrator

```powershell
npm run dev
```

1. Open http://localhost:3001/register, register your own account, then confirm
   its email (local inbox for the local stack). Use the required phone and
   password format shown by the registration screen.
2. Find that confirmed account UUID in Studio/Dashboard > Authentication > Users.
3. Open `supabase/bootstrap-admin.sql`, replace its zero UUID with that UUID,
   and run the complete file in the NEW project's SQL Editor as database owner.
   It refuses unknown/unconfirmed users and refuses a second bootstrap.
4. Sign in, open `/account/security`, enroll an authenticator and complete TOTP
   verification. Administrator actions require MFA. Keep recovery codes private.
5. Add products at `/admin`; set stock through the stock UI. Optionally run
   `supabase/demo-products.sql` for two synthetic, zero-stock products.
6. Register a separate customer, confirm its email, then approve it in the admin UI.

The installation starts without a default administrator, fixed password or
real customer records. Email confirmation alone never grants administrator access.
The empty-install exception in the first security migration applies only when
both Auth and profile tables are empty; populated legacy databases still require
an existing confirmed administrator.

## 5. Orders and optional integrations

Order requests need payment configuration. Set your own details as database owner:

```sql
update public.b2b_payment_settings
set iban='YOUR_IBAN', beneficiary='YOUR_LEGAL_NAME', bank='YOUR_BANK'
where id=true;
```

Do not use real bank details in shared demos. Images use the public product-images
bucket; receipts use the private order-receipts bucket. Migrations create both
buckets and policies. All stock changes go through the auditable stock workflow.

Email notifications are optional. Leave RESEND_API_KEY, NOTIFICATION_FROM and
NOTIFICATION_TO empty to disable them. See [order documentation](order-requests.md)
for the optional Edge Function and scheduler. No old operator email, website or
scheduled production job is configured by the database migrations.

## 6. Build and verify

```powershell
npm run typecheck
npm run lint
npm test
npm run test:concurrency
npm run build
npm start
```

Keep the same environment for build and runtime; public settings are bundled at
build time. Before using a hosted instance, exercise email confirmation, first
admin bootstrap, MFA, customer approval, image upload, private receipt access,
order creation and payment confirmation with synthetic records in the new project.
See validation.md for the dedicated hosted regression results. A public application
website is separate from this local application and hosted backend setup.

## Optional live staging regression

The hosted suite mutates only a deliberately selected new project and the local
application on port 3001. It refuses existing accounts/inventory, except for
explicitly opted-in retained synthetic test history. Never use a production ref.
With the app running and .env.local pointing to the new staging project:

```powershell
$env:RUN_HOSTED_SMOKE='1'
$env:HOSTED_TEST_PROJECT_REF='YOUR_NEW_STAGING_PROJECT_REF'
npm run test:hosted
```

It generates email confirmation links without sending email, verifies real
tokens, enrolls real TOTP, and exercises Auth, Storage, PDFs and order endpoints.
It disables and demotes its random-password test accounts, clears synthetic bank
settings, and retains clearly labeled audit/order/stock records. Results are saved
under ignored tmp/. Repeating in the same disposable project requires
HOSTED_TEST_ALLOW_SYNTHETIC_HISTORY=1 and rejects non-test or active existing users.

For installations imported through SQL Editor, keep managing them through SQL
Editor unless you deliberately reconcile the applied migration history with the
CLI's migration repair command before using CLI pushes. The SQL bundle installs
the schema; it does not invent CLI migration-history entries.
