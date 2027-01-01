/**
 * Runs before `drizzle-kit migrate`. Stops when a pending migration deletes
 * something, unless it was started with `db:migrate:deletions`.
 */
import { assertDeletionsConfirmed, readMigrations } from "./index";
import { connectFromEnv } from "./neon-query";

const confirmed = process.argv.includes("--confirm-deletions");
try {
  await assertDeletionsConfirmed(connectFromEnv(), readMigrations(), confirmed);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
