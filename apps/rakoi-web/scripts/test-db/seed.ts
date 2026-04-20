const SEED_EMAIL = "e2e-seed@rakoi.dev";

async function main() {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) {
    console.error("TEST_DATABASE_URL is required");
    process.exit(1);
  }

  // Dynamic imports so the env guard runs before module resolution.
  const { createDatabaseClient } = await import("@rakoi/infra-db/client");
  const schema = await import("@rakoi/infra-db/schemas");
  const { eq } = await import("drizzle-orm");

  const db = createDatabaseClient(url);

  const existing = await db
    .select()
    .from(schema.userTable)
    .where(eq(schema.userTable.email, SEED_EMAIL));

  if (existing.length > 0) {
    console.log(`seed user already present (${existing[0]!.id})`);
    process.exit(0);
  }

  console.log(
    "seed user missing. Use Playwright global-setup to sign up via Better Auth, " +
      "which will create a cryptographically valid password hash. " +
      "This script only reports state; it does not bypass auth.",
  );
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
