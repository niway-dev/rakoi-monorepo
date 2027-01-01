/**
 * Runs before `drizzle-kit push`. Push compares with the live database and drops
 * what differs, so it is only for disposable databases without migration history.
 */
import { hasMigrationHistory } from "./index";
import { connectFromEnv } from "./neon-query";

if (await hasMigrationHistory(connectFromEnv())) {
  console.error("This database uses migrations. Run db:generate and db:migrate, not db:push.");
  process.exit(1);
}
