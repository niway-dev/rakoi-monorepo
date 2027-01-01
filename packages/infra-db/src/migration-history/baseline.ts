/**
 * Adopts migrations on a database that `db:push` built. Run once per database.
 * Writes only to `drizzle.__drizzle_migrations`; application tables stay as they are.
 *
 * Usage: DATABASE_URL="<url>" bun run db:baseline
 */
import { baselineDatabase, readBaselineColumns, readMigrations } from "./index";
import { connectFromEnv } from "./neon-query";

const migrations = readMigrations();
await baselineDatabase(connectFromEnv(), migrations, readBaselineColumns());
console.log(`Recorded ${migrations[0]?.tag} as applied. Use db:migrate from now on.`);
