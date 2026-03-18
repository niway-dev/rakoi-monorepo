import { text, timestamp, integer, index } from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";
import { createTable } from "../utils/table-creator";
import { groupTable, groupMemberTable } from "./group";

export const settlementTable = createTable(
  "settlement",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    groupId: text("group_id")
      .notNull()
      .references(() => groupTable.id, { onDelete: "cascade" }),
    // @deprecated — remove after data migration, replaced by debtorId
    fromMemberId: text("from_member_id").references(() => groupMemberTable.id),
    // @deprecated — remove after data migration, replaced by creditorId
    toMemberId: text("to_member_id").references(() => groupMemberTable.id),
    // @deprecated — remove after data migration, replaced by originalAmount
    amount: integer("amount"),
    // @deprecated — remove after data migration, moved to payment table
    method: text("method"),
    // @deprecated — remove after data migration, moved to payment table
    note: text("note"),
    // New columns — require data migration before deploy
    debtorId: text("debtor_id")
      .notNull()
      .references(() => groupMemberTable.id),
    creditorId: text("creditor_id")
      .notNull()
      .references(() => groupMemberTable.id),
    originalAmount: integer("original_amount").notNull(),
    remainingAmount: integer("remaining_amount").notNull(),
    overpaymentAmount: integer("overpayment_amount").notNull().default(0),
    status: text("status").notNull().default("pending"),
    // Phase 2 forward-compat
    billingPeriodId: text("billing_period_id"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
    resolvedAt: timestamp("resolved_at"),
    deletedAt: timestamp("deleted_at"),
  },
  (table) => [
    index("settlement_groupId_idx").on(table.groupId),
    index("settlement_debtorId_idx").on(table.debtorId),
    index("settlement_creditorId_idx").on(table.creditorId),
  ],
);

export const settlementRelations = relations(settlementTable, ({ one }) => ({
  group: one(groupTable, {
    fields: [settlementTable.groupId],
    references: [groupTable.id],
  }),
  debtor: one(groupMemberTable, {
    fields: [settlementTable.debtorId],
    references: [groupMemberTable.id],
    relationName: "settlementDebtor",
  }),
  creditor: one(groupMemberTable, {
    fields: [settlementTable.creditorId],
    references: [groupMemberTable.id],
    relationName: "settlementCreditor",
  }),
}));
