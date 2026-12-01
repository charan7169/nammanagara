/*
 * Initializes an empty NAMMA NAGARA PostgreSQL database from prisma/schema.sql.
 * It intentionally refuses to run when the application schema already exists.
 */
const fs = require('fs');
const path = require('path');
const { Client } = require('pg');
require('dotenv').config();

async function main() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('DATABASE_URL is required. Copy .env.example to .env and configure a development database.');
  }

  const client = new Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    const existing = await client.query(
      "SELECT to_regclass('public.super_admins') AS super_admins, to_regclass('public.complaints') AS complaints"
    );
    if (existing.rows[0].super_admins || existing.rows[0].complaints) {
      throw new Error('Refusing to initialize: NAMMA NAGARA tables already exist. This command never alters or destroys existing data.');
    }

    const schemaPath = path.resolve(__dirname, '..', 'prisma', 'schema.sql');
    const schema = fs.readFileSync(schemaPath, 'utf8');
    await client.query(schema);
    console.log('NAMMA NAGARA database schema initialized successfully.');
  } finally {
    await client.end();
  }
}

main().catch((error) => {
  console.error(`Database initialization failed: ${error.message}`);
  process.exitCode = 1;
});
