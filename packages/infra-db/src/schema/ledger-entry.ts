import { text, timestamp, integer, index } from "drizzle-orm/pg-core";
import { createTable } from "../utils/table-creator";
import { userTable } from "./auth";

export const ledgerEntryTable = createTable(
  "ledger_entry",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    userId: text("user_id")
      .notNull()
      .references(() => userTable.id, { onDelete: "cascade" }),
    type: text("type").notNull(), // "income" | "expense"
    amount: integer("amount").notNull(),
    currency: text("currency").notNull().default("PEN"),
    category: text("category").notNull(),
    description: text("description").notNull(),
    date: timestamp("date").notNull(),
    receiptUrl: text("receipt_url"),
    note: text("note"),
    source: text("source").notNull().default("manual"), // "manual" | "group_expense" | "recurring_bill"
    sourceId: text("source_id"),
    syncStatus: text("sync_status").notNull().default("detached"), // "synced" | "out_of_sync" | "detached"
    status: text("status").notNull().default("confirmed"), // "pending" | "confirmed" | "skipped"
    confirmedAt: timestamp("confirmed_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
    deletedAt: timestamp("deleted_at"),
  },
  (table) => [
    index("ledgerEntry_userId_idx").on(table.userId),
    index("ledgerEntry_sourceId_idx").on(table.sourceId),
    index("ledgerEntry_date_idx").on(table.date),
    index("ledgerEntry_userId_status_idx").on(table.userId, table.status),
  ],
);
