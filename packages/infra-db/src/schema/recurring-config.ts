import { text, timestamp, integer, boolean, index } from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";
import { createTable } from "../utils/table-creator";
import { groupTable, groupMemberTable } from "./group";

export const recurringConfigTable = createTable(
  "recurring_config",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    groupId: text("group_id")
      .notNull()
      .references(() => groupTable.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    amount: integer("amount").notNull(),
    frequency: text("frequency").notNull(),
    billingDay: integer("billing_day").notNull(),
    splitMode: text("split_mode").notNull().default("equal"),
    customSplits: text("custom_splits"),
    payerId: text("payer_id")
      .notNull()
      .references(() => groupMemberTable.id),
    // JSON array of member IDs who participate. Null = all active members.
    memberIds: text("member_ids"),
    startDate: timestamp("start_date").notNull(),
    isActive: boolean("is_active").notNull().default(true),
    // Null while paused, and on rows the daily job has not seen yet.
    nextDueDate: timestamp("next_due_date"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index("recurringConfig_groupId_idx").on(table.groupId),
    index("recurringConfig_payerId_idx").on(table.payerId),
  ],
);

export const recurringConfigRelations = relations(recurringConfigTable, ({ one }) => ({
  group: one(groupTable, {
    fields: [recurringConfigTable.groupId],
    references: [groupTable.id],
  }),
  payer: one(groupMemberTable, {
    fields: [recurringConfigTable.payerId],
    references: [groupMemberTable.id],
    relationName: "recurringPayer",
  }),
}));
