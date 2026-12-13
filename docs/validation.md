# Validation record

Validated on Windows on 2026-12-13:

- `npm ci`: succeeded using package-lock.json.
- `npm run typecheck`: passed.
- `npm run lint`: passed.
- `npm test`: 129 passed, 0 failed, 0 skipped.
- `npm run test:concurrency`: all 8 scenarios passed using a disposable native PostgreSQL cluster.
- `npm run build`: succeeded with explicitly fake, local build settings.
- `npx --yes supabase@3.6.0 config validate`: valid, no errors or warnings.
- `git diff --cached --check`: passed.

The fresh-install test applies all 15 application migrations in order to an
empty PostgreSQL engine with modeled Supabase Auth/Storage infrastructure. It
checks confirmed-user bootstrap, pending registration, MFA gates, customer
approval, stock movements and permissions. It caught and resolved a migration
interaction where notification setup revoked authenticated schema access
required by MFA policies.

The full Supabase stack has not been started on this machine: a Docker runtime
is not available. Hosted email confirmation, actual Auth MFA, Storage HTTP
uploads and a complete browser order flow still require a new local/staging
Supabase instance and its own credentials. No remote project was created or
modified and no email was sent. The build placeholder settings are not usable
credentials and were never saved in .env.local.

The original Desktop/ToyLogix-main working tree was only read. Its pre-existing
modified and untracked file list was unchanged at the final comparison.
