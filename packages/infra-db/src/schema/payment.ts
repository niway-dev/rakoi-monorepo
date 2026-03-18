import { text, timestamp, integer, index } from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";
import { createTable } from "../utils/table-creator";
import { groupMemberTable } from "./group";
import { settlementTable } from "./settlement";

export const paymentTable = createTable(
  "payment",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    settlementId: text("settlement_id")
      .notNull()
      .references(() => settlementTable.id, { onDelete: "cascade" }),
    amount: integer("amount").notNull(),
    method: text("method").notNull(),
    status: text("status").notNull().default("payment_submitted"),
    submittedBy: text("submitted_by")
      .notNull()
      .references(() => groupMemberTable.id),
    note: text("note"),
    disputeReason: text("dispute_reason"),
    submittedAt: timestamp("submitted_at").defaultNow().notNull(),
    confirmedAt: timestamp("confirmed_at"),
    disputedAt: timestamp("disputed_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
    deletedAt: timestamp("deleted_at"),
  },
  (table) => [
    index("payment_settlementId_idx").on(table.settlementId),
    index("payment_submittedBy_idx").on(table.submittedBy),
    index("payment_status_idx").on(table.status),
  ],
);

export const paymentRelations = relations(paymentTable, ({ one }) => ({
  settlement: one(settlementTable, {
    fields: [paymentTable.settlementId],
    references: [settlementTable.id],
  }),
  submittedByMember: one(groupMemberTable, {
    fields: [paymentTable.submittedBy],
    references: [groupMemberTable.id],
    relationName: "paymentSubmitter",
  }),
}));
