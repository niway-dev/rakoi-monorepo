import { text, timestamp, integer, index } from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";
import { createTable } from "../utils/table-creator";
import { groupTable } from "./group";
import { expenseTable } from "./expense";

export const billingPeriodTable = createTable(
  "billing_period",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    groupId: text("group_id")
      .notNull()
      .references(() => groupTable.id, { onDelete: "cascade" }),
    periodStart: timestamp("period_start").notNull(),
    periodEnd: timestamp("period_end").notNull(),
    totalAmount: integer("total_amount").notNull(),
    expenseId: text("expense_id").references(() => expenseTable.id),
    status: text("status").notNull().default("active"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index("billingPeriod_groupId_idx").on(table.groupId),
    index("billingPeriod_status_idx").on(table.status),
  ],
);

export const billingPeriodRelations = relations(billingPeriodTable, ({ one }) => ({
  group: one(groupTable, {
    fields: [billingPeriodTable.groupId],
    references: [groupTable.id],
  }),
  expense: one(expenseTable, {
    fields: [billingPeriodTable.expenseId],
    references: [expenseTable.id],
  }),
}));
