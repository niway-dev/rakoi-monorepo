import { text, timestamp, integer, index, uniqueIndex } from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";
import { createTable } from "../utils/table-creator";
import { groupTable } from "./group";
import { expenseTable } from "./expense";
import { recurringConfigTable } from "./recurring-config";

export const billingPeriodTable = createTable(
  "billing_period",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    groupId: text("group_id")
      .notNull()
      .references(() => groupTable.id, { onDelete: "cascade" }),
    recurringConfigId: text("recurring_config_id").references(() => recurringConfigTable.id, {
      onDelete: "set null",
    }),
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
    // One period per config and day. Old rows have no config, and nulls never collide.
    uniqueIndex("billingPeriod_configId_periodStart_idx").on(
      table.recurringConfigId,
      table.periodStart,
    ),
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
