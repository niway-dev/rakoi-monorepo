import { neon } from "@neondatabase/serverless";
import type { RunQuery } from "./index";

/** For the command-line scripts: queries the database in DATABASE_URL, or exits. */
export function connectFromEnv(): RunQuery {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    console.error("ERROR: DATABASE_URL environment variable is required");
    process.exit(1);
  }
  const sql = neon(databaseUrl);
  return (text, params) => sql.query(text, params);
}
