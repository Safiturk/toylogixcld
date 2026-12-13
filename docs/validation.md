# Validation record

Validated on Windows and GitHub Actions on 2026-12-13:

- `npm ci`, TypeScript, ESLint and production build: passed.
- `npm test`: 129 passed, 0 failed, 0 skipped.
- `npm run test:concurrency`: all 8 native PostgreSQL concurrency scenarios passed.
- `npx --yes supabase@3.6.0 config validate`: valid, no errors or warnings.
- The initial publication passed every GitHub Actions check.

## Fresh installation

The empty-schema regression applies all 16 application migrations in order with
modeled Supabase infrastructure. It covers confirmed-user bootstrap, pending
profiles, MFA gates, customer approval, stock movements and permissions. It also
checks that the public stock RPC is SECURITY INVOKER and ordinary customers
cannot list product-image metadata.

The migration sequence fixed a notification/MFA schema-grant conflict. Fresh
installations now start with blank payment settings, requiring deliberate setup.

## Dedicated hosted Supabase project

A new Free-plan organization and project were created separately from the original
deployment. The complete application schema and buckets were installed. All 14
public application tables have RLS enabled. Local .env.local contains only the new
project's credentials and is ignored by Git.

The hosted smoke suite passed twice, including after final access-policy changes:

1. Explicit project identity and existing-data guards.
2. Real Auth confirmation tokens, pending profiles and application login rejection
   before customer approval. Tokens were generated without dispatching email.
3. Real administrator login, TOTP enrollment/verification and AAL1/AAL2 enforcement.
4. Customer approval, successful login and denied self-promotion.
5. Auditable stock changes, denied direct stock writes, real image uploads,
   public image downloads, and denied customer image uploads/metadata listing.
6. Order API, blank-bank guard, price totals, idempotency and cross-customer isolation.
7. PDF generation, invalid upload rejection and private receipt ownership over
   actual Storage HTTP requests.
8. Payment-status confirmation retries deducting stock exactly once.
9. Cross-origin rejection and immediate access revocation with an unchanged JWT.

Synthetic accounts were demoted, rejected and disabled; their sessions were signed
out. Payment settings were cleared. Labeled synthetic stock/order/audit records
were retained. No actual payment, customer data or outgoing email was involved.
The bootstrap SQL can still create the owner's first real administrator after
they register and confirm their own account.

## Supabase advisors and remaining scope

Security Advisor: 0 errors; 1 remaining warning for leaked-password protection,
which the Dashboard states requires Pro or above. No paid upgrade was made.
Performance Advisor: 0 errors, 0 warnings; informational index suggestions remain.

The browser check confirmed signed-out visitors are redirected to the login page
and the independent project branding is displayed. The user's Chrome extension
injected `bis_skin_checked` attributes, producing a development hydration warning;
application source did not contain those attributes. Authenticated workflows were
tested through real application HTTP endpoints and Supabase APIs, rather than a
complete click-through of every browser screen.

External SMTP inbox delivery and optional notification workers are not configured
or tested. A public website has not been deployed; the production build runs locally
on port 3001 against the new hosted backend. Docker was not needed for hosted tests.

The original Desktop/ToyLogix-main source and original Supabase projects were not
modified. Its pre-existing modified/untracked file list remained unchanged.
