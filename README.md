# toylogixcld

An independent, MIT-licensed distribution derived from ToyLogix, for self-hosted
B2B catalogs, inventory and order requests. Maintained by Safiturk.
This repository is a new distribution of the same codebase, not an unrelated
project or evidence of an established contributor community.

## Features

- Searchable catalog, favorites, cart and order tracking.
- Customer approval and administrator MFA.
- Stock movements, barcode entry, inventory history and Excel exports.
- PDF order summaries and private payment receipt uploads.
- PostgreSQL row-level security, transactional stock updates and tests.

Next.js 16, React 19, TypeScript, Supabase and Tailwind CSS 4.
The interface currently uses Romanian and RON.

## Quick start

Requirements: Node.js 22.6+, npm and a **new, empty Supabase project**.
Local Supabase additionally needs the official CLI and a Docker-compatible runtime.

```powershell
npm ci
Copy-Item .env.example .env.local
```

Follow [the setup guide](docs/setup.md) to create the database, fill in environment
variables and bootstrap your administrator. Then:

```powershell
npm run dev
```

Open http://localhost:3001. This distribution uses a separate directory, port and
database. Existing ToyLogix deployments are not involved.

## Validation

```powershell
npm run typecheck
npm run lint
npm test
npm run test:concurrency
npm run build
```

Tests run against isolated databases. The fresh-install regression applies every
application migration to an empty PostgreSQL schema with modeled Supabase services;
it also checks profile bootstrap and access boundaries. Full Supabase Auth/Storage
integration requires the local stack or a new staging project.

A separate hosted Supabase installation has also passed the opt-in live API
suite, including real confirmation tokens, TOTP, image/receipt uploads, order
idempotency and stock confirmation. See [validation details](docs/validation.md).
The live suite is not run in CI and must only target a disposable new staging project.

## Documentation and contributions

- [Installation and first administrator](docs/setup.md)
- [Security](docs/security.md)
- [Stock management](docs/stock-management.md)
- [Orders and optional notifications](docs/order-requests.md)
- [Contributing](CONTRIBUTING.md)
- [Program application draft](docs/claude-oss-application.md)
- [Measured OpenSSF criticality status](docs/criticality.md)
- [Release notes](CHANGELOG.md)

## License

Application source: [MIT](LICENSE). The bundled Noto Sans font retains its
[SIL Open Font License](public/fonts/OFL.txt); see [third-party notices](THIRD_PARTY_NOTICES.md).
The license added here applies to this distribution. Original ToyLogix files,
repository and deployment have not been changed.
