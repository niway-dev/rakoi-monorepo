import { text, timestamp, index, uniqueIndex, integer } from "drizzle-orm/pg-core";
import { createTable } from "../utils/table-creator";
import { recurringBillTable } from "./recurring-bill";
import { userTable } from "./auth";
import { ledgerEntryTable } from "./ledger-entry";

export const recurringBillEntryTable = createTable(
  "recurring_bill_entry",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    recurringBillId: text("recurring_bill_id")
      .notNull()
      .references(() => recurringBillTable.id),
    userId: text("user_id")
      .notNull()
      .references(() => userTable.id, { onDelete: "cascade" }),
    month: text("month").notNull(), // "YYYY-MM"
    dueDate: timestamp("due_date").notNull(),
    paidAt: timestamp("paid_at"),
    ledgerEntryId: text("ledger_entry_id").references(() => ledgerEntryTable.id),
    amountOverride: integer("amount_override"),
    note: text("note"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    deletedAt: timestamp("deleted_at"),
  },
  (table) => [
    index("recurringBillEntry_userId_idx").on(table.userId),
    index("recurringBillEntry_userId_month_idx").on(table.userId, table.month),
    uniqueIndex("recurringBillEntry_billId_month_uniq").on(table.recurringBillId, table.month),
  ],
);
