# Supabase Cloud migration plan

## Current architecture and compatibility

NAMMA NAGARA remains an Express application using `pg` for server-side PostgreSQL access. No frontend code talks to a database or Supabase Data API. This architecture can be retained unchanged when the database URL is switched to a Supabase Cloud connection pooler.

The existing `server/prisma/schema.sql` is compatible in design with Supabase PostgreSQL: 25 application tables, 79 indexes (including PostGIS GiST indexes), 10 triggers, two trigger functions, `pgcrypto` UUID generation, PostGIS `geography` columns, foreign keys, and `BEGIN`/`COMMIT` complaint writes. The complaint-area lookup uses `ST_Covers`, `ST_SetSRID`, and `ST_MakePoint`; these are PostGIS functions and require no query rewrite.

## Prepared assets

- `server/prisma/schema.sql`: unchanged baseline schema. It is the single source of truth and must not be applied to a database with existing NAMMA NAGARA tables.
- `server/prisma/supabase-security.sql`: RLS and privilege hardening for the server-only access model; apply after the baseline schema.
- `server/.env.example`: Supabase TLS, conservative pool settings, and server-only Storage variables.

## Do not apply yet

No Supabase project for NAMMA NAGARA is connected to this workspace. The only discoverable account project is an inactive, unrelated demo project and must not be reused. No SQL has been applied and no cloud connection was attempted.

## Required dashboard actions

1. Create or select the dedicated NAMMA NAGARA Supabase project in an appropriate region (for Bengaluru, Mumbai / `ap-south-1` is normally suitable).
2. In **Database → Extensions**, enable `postgis` and `pgcrypto`.
3. In **Connect**, copy the **Transaction pooler** connection string. Add it only to `server/.env` as `DATABASE_URL`; set `DB_SSL=true` and retain `DB_POOL_MAX=5`.
4. In **SQL Editor**, first run the contents of `server/prisma/schema.sql` on the empty project, then run `server/prisma/supabase-security.sql`.
5. In **Storage**, create a private bucket named `namma-nagara-private`. Do not make it public and do not add broad `storage.objects` policies. The application currently retains local protected photo storage; Storage integration will be implemented after the project is connected and tested.
6. Provide the project reference and confirm the database connection string has been placed in the local `server/.env`. Do not paste database passwords or service-role keys into chat.

## After connection is available

1. Inspect extensions, tables, indexes, functions, triggers, RLS state, and privileges through Supabase.
2. Start the API and verify its health/database connection.
3. Use a real Google ID token to authenticate a citizen; then submit a real image and location.
4. Verify matched and unmatched PostGIS-area behavior, transaction integrity, protected photo retrieval, complaint list/detail/status retrieval, backend tests, and client tests/build.
5. Only after these pass, migrate the existing protected photo implementation to private Supabase Storage using a server-only service-role key. The key never belongs in the browser.
