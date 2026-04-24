import { neon, neonConfig, Pool } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { drizzle as drizzleServerless } from "drizzle-orm/neon-serverless";
import ws from "ws";

import * as schema from "../schema";

neonConfig.webSocketConstructor = ws;

// To work in edge environments (Cloudflare Workers, Vercel Edge, etc.), enable querying over fetch
// neonConfig.poolQueryViaFetch = true
const sql = neon(process.env.DATABASE_URL || "");
export const db = drizzle(sql, { schema });

export const createDatabaseClient = (databaseUrl: string) => {
  const sql = neon(databaseUrl);
  return drizzle(sql, { schema });
};

export type DatabaseClient = ReturnType<typeof createDatabaseClient>;

/**
 * Creates a WebSocket-backed drizzle client that supports real PG transactions.
 * The `neon-http` driver (used by `createDatabaseClient`) throws on `.transaction()`,
 * so operations that need atomicity (e.g. member merges) must use this client.
 *
 * Always pair with `pool.end()` in a finally block to release the connection.
 */
export const createTransactionalClient = (databaseUrl: string) => {
  const pool = new Pool({ connectionString: databaseUrl });
  const db = drizzleServerless(pool, { schema });
  return { db, pool };
};

export type TransactionalClient = ReturnType<typeof createTransactionalClient>["db"];
