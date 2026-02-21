import { text, timestamp, integer, index } from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";
import { createTable } from "../utils/table-creator";
import { userTable } from "./auth";
import { groupTable } from "./group";

export const settlementTable = createTable(
  "settlement",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    groupId: text("group_id")
      .notNull()
      .references(() => groupTable.id, { onDelete: "cascade" }),
    fromUserId: text("from_user_id")
      .notNull()
      .references(() => userTable.id),
    toUserId: text("to_user_id")
      .notNull()
      .references(() => userTable.id),
    amount: integer("amount").notNull(),
    note: text("note"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("settlement_groupId_idx").on(table.groupId),
    index("settlement_fromUserId_idx").on(table.fromUserId),
    index("settlement_toUserId_idx").on(table.toUserId),
  ],
);

export const settlementRelations = relations(settlementTable, ({ one }) => ({
  group: one(groupTable, {
    fields: [settlementTable.groupId],
    references: [groupTable.id],
  }),
  fromUser: one(userTable, {
    fields: [settlementTable.fromUserId],
    references: [userTable.id],
    relationName: "settlementFrom",
  }),
  toUser: one(userTable, {
    fields: [settlementTable.toUserId],
    references: [userTable.id],
    relationName: "settlementTo",
  }),
}));
