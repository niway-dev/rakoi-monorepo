// Tables use the `rakoi_` prefix (see packages/infra-db/src/utils/table-creator.ts
// and packages/infra-db/src/config). Children listed before parents for readability;
// CASCADE still handles FK relations.
const TABLES = [
  "rakoi_payment",
  "rakoi_settlement",
  "rakoi_expense_split",
  "rakoi_expense_payer",
  "rakoi_expense",
  "rakoi_billing_period",
  "rakoi_recurring_config",
  "rakoi_join_request",
  "rakoi_group_invite",
  "rakoi_group_member",
  "rakoi_group",
  "rakoi_friendship",
  "rakoi_notification",
  "rakoi_share_summary",
  "rakoi_category",
  "rakoi_session",
  "rakoi_account",
  "rakoi_verification",
  "rakoi_user",
];

async function main() {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) {
    console.error("TEST_DATABASE_URL is not set. Refusing to run against prod DB.");
    process.exit(1);
  }
  if (!/test/i.test(url) && !process.env.ALLOW_NON_TEST_DB) {
    console.error(
      "TEST_DATABASE_URL doesn't look like a test branch (no 'test' in the URL). " +
        "Set ALLOW_NON_TEST_DB=1 to override.",
    );
    process.exit(1);
  }

  // Dynamic imports so the env guard runs before module resolution. This keeps
  // the "forgot to set TEST_DATABASE_URL" failure path fast and legible.
  const { createDatabaseClient } = await import("@rakoi/infra-db/client");
  const { sql } = await import("drizzle-orm");

  const db = createDatabaseClient(url);
  for (const t of TABLES) {
    await db.execute(sql.raw(`TRUNCATE TABLE "${t}" RESTART IDENTITY CASCADE;`));
    console.log(`truncated ${t}`);
  }
  console.log("done");
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
