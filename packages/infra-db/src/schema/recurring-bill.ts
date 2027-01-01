import { text, timestamp, integer, boolean, index } from "drizzle-orm/pg-core";
import { createTable } from "../utils/table-creator";
import { userTable } from "./auth";

export const recurringBillTable = createTable(
  "recurring_bill",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    userId: text("user_id")
      .notNull()
      .references(() => userTable.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    amount: integer("amount").notNull(),
    currency: text("currency").notNull().default("PEN"),
    category: text("category").notNull().default("services"),
    type: text("type", { enum: ["expense", "income"] })
      .notNull()
      .default("expense"),
    dueDayOfMonth: integer("due_day_of_month").notNull(),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    deletedAt: timestamp("deleted_at"),
  },
  (table) => [
    index("recurringBill_userId_idx").on(table.userId),
    index("recurringBill_userId_active_idx").on(table.userId, table.active),
  ],
);
