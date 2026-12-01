# Development database setup

> Supabase Cloud is now the primary database strategy. For the current cloud
> migration steps, see [Supabase Cloud migration plan](supabase-migration.md).
> The local PostgreSQL instructions below are retained for reference only; do
> not remove the local installation or the `namma_nagara` database.

## Prerequisites

Install PostgreSQL 16 or later with the PostGIS extension bundle. The current workstation has neither PostgreSQL command-line tools nor Docker available, so this must be done before live testing.

## Create a local development database

Use pgAdmin's Query Tool while connected as a PostgreSQL administrator, or run these statements in `psql` after installation:

```sql
CREATE ROLE namma_nagara_dev LOGIN PASSWORD 'choose-a-local-development-password';
CREATE DATABASE namma_nagara OWNER namma_nagara_dev;
```

Do not run these statements against a shared or production database.

## Configure the backend

1. Copy `server/.env.example` to `server/.env`.
2. Set `DATABASE_URL` to the local development connection string, for example:

   ```text
   postgresql://namma_nagara_dev:choose-a-local-development-password@localhost:5432/namma_nagara
   ```

3. Replace `JWT_SECRET` with a local random value of at least 32 characters.
4. Configure a real Google OAuth web client if citizen login is being tested. Add `http://localhost:5173` as an authorized JavaScript origin. Never commit `.env`.

## Initialize safely

From `server/`, run:

```powershell
npm run migrate
```

The command reads `prisma/schema.sql`, enables PostGIS and pgcrypto, and creates the NAMMA NAGARA schema only when application tables do not exist. If `super_admins` or `complaints` already exists, it stops before changing data.

## Verify after initialization

```sql
SELECT extname FROM pg_extension WHERE extname IN ('postgis', 'pgcrypto');
SELECT COUNT(*) AS application_tables FROM pg_tables WHERE schemaname = 'public';
SELECT tgname, tgrelid::regclass FROM pg_trigger WHERE NOT tgisinternal ORDER BY tgrelid::regclass::text, tgname;
```

Then run `npm run dev` in `server/` and `client/`. Use a real Google-authenticated citizen session to submit a JPEG/PNG/WebP photo with device location. Confirm both matched-area and unmatched-area submissions, then retrieve the report as the same citizen. The unmatched case must have null area/office fields and an `audit_logs` action of `complaint.pending_geographic_allocation`.
