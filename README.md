# AlJazayeh Internal System

Company internal platform (360°) with multi-organization tenancy, RBAC, and Postgres Row Level Security (RLS).

For a full product/architecture walkthrough (modules, inquiry CRM, multi-company bootstrap, workflows), see **[SYSTEM.md](SYSTEM.md)**.

## Stack

| Layer | Choice |
| --- | --- |
| App | Next.js (App Router) + TypeScript + Tailwind |
| DB | PostgreSQL 16+ |
| ORM | Drizzle |
| Auth | Cookie session + bcrypt password hashes |
| Tenancy | `organizations.id` (UUID) + URL `/{ORG_CODE}` |

## Local setup

1. PostgreSQL 16 or newer, with an empty database and an owner login for it.
2. Copy env:

```bash
cp .env.example .env.local
```

3. Ensure `.env.local` has:

- `DATABASE_URL` — the app's own login role (RLS applies). Created for you by the migration step.
- `DATABASE_URL_ADMIN` — owner of the database, used only for migrations and seeding
- `AUTH_SECRET` — long random string

4. Install + migrate + seed:

```bash
npm install
npm run db:setup
npm run dev
```

To look around with data already in place, load the demo company (staff, logins, attendance,
forms at different stages of approval, inquiries at different steps):

```bash
npm run db:demo
```

**On Windows without typing commands:** double-click `start-windows.cmd`. It stops any copy
already running, gets the latest `main`, installs, updates the database, loads the demo company
if it is not there yet, starts the system and opens the browser.

Development login: `admin` / `admin` (the owner). In production, set `OWNER_USERNAME` and
`OWNER_PASSWORD` before seeding; `admin` / `admin` is refused there.

## Running it in the office

One Windows computer serves the system to the office network. The files named `office-…` set it
up and look after it there, without sample data and without the development login:

| Double-click | What it does |
| --- | --- |
| `office-install` | Installs, creates the database and `.env.local`, creates the owner's login, builds. Safe to run again. |
| `office-start` | Starts the built system for the whole network and shows the address the other computers open. |
| `office-backup` | Saves everything into one file under `backups/`. Can be scheduled daily. |
| `office-restore` | Puts a chosen backup back, after saving the present state. |
| `office-update` | Backup, new version (git pull where there is a clone), database update, build. |
| `office-owner-password` | Sets a new password for the owner's login. |

Each is a one-line launcher for a script in `scripts/office/`, which also runs on Linux and
macOS (`node scripts/office/install.mjs`). The office opens the system over plain `http`, so the
installer writes `ALLOW_HTTP=true`; leave that out wherever the system sits behind `https`.

Step-by-step instructions for the office: **[docs/HANDOVER.md](docs/HANDOVER.md)**. How to use
the system: **[docs/USER-GUIDE.md](docs/USER-GUIDE.md)**.

## Canonical model

```text
Company (tenant)
  └── Staff member ── optional login (user)
        ├── departments  → what they can open and do
        └── administrator flag → company settings and logins
```

- A person can use a company when they have an **active staff record with a login** there.
- Every rule about who may do what is in `src/lib/access/access.ts`.
- The database (Row Level Security) keeps companies apart and blocks privilege escalation.
- URL: `/{ORG_CODE}`; queries run inside `withTenantContext(userId, ...)`.

Modules must follow [src/db/DEPARTMENT_CONTRACT.md](src/db/DEPARTMENT_CONTRACT.md).

## Scripts

- `npm run check` — lint + typecheck
- `npm test` — permission and workflow tests against the database in `.env.local`
- `npm run db:generate` — write a migration from changes in `src/db/schema.ts`
- `npm run db:migrate` — apply migrations, provision the app role, verify every table has RLS
- `npm run db:seed` — create the owner login
- `npm run db:setup` — migrate + seed
- `npm run db:demo` — load the demo company (not for production)

Changing the database: see [src/db/DEPARTMENT_CONTRACT.md](src/db/DEPARTMENT_CONTRACT.md) §4.
