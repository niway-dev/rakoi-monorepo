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
    fromMemberId: text("from_member_id")
      .notNull()
      .references(() => groupMemberTable.id),
    toMemberId: text("to_member_id")
      .notNull()
      .references(() => groupMemberTable.id),
    amount: integer("amount").notNull(),
    status: text("status").notNull().default("pending"),
    method: text("method"),
    note: text("note"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index("settlement_groupId_idx").on(table.groupId),
    index("settlement_fromMemberId_idx").on(table.fromMemberId),
    index("settlement_toMemberId_idx").on(table.toMemberId),
  ],
);

export const settlementRelations = relations(settlementTable, ({ one }) => ({
  group: one(groupTable, {
    fields: [settlementTable.groupId],
    references: [groupTable.id],
  }),
  fromMember: one(groupMemberTable, {
    fields: [settlementTable.fromMemberId],
    references: [groupMemberTable.id],
    relationName: "settlementFrom",
  }),
  toMember: one(groupMemberTable, {
    fields: [settlementTable.toMemberId],
    references: [groupMemberTable.id],
    relationName: "settlementTo",
  }),
}));
