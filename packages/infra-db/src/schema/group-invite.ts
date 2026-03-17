import { text, timestamp, integer, index, uniqueIndex } from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";
import { createTable } from "../utils/table-creator";
import { userTable } from "./auth";
import { groupTable } from "./group";

export const groupInviteTable = createTable(
  "group_invite",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    groupId: text("group_id")
      .notNull()
      .references(() => groupTable.id, { onDelete: "cascade" }),
    code: text("code").notNull(),
    createdBy: text("created_by")
      .notNull()
      .references(() => userTable.id),
    maxUses: integer("max_uses"),
    useCount: integer("use_count").notNull().default(0),
    expiresAt: timestamp("expires_at"),
    deactivatedAt: timestamp("deactivated_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("groupInvite_code_idx").on(table.code),
    index("groupInvite_groupId_idx").on(table.groupId),
  ],
);

export const groupInviteRelations = relations(groupInviteTable, ({ one }) => ({
  group: one(groupTable, {
    fields: [groupInviteTable.groupId],
    references: [groupTable.id],
  }),
  creator: one(userTable, {
    fields: [groupInviteTable.createdBy],
    references: [userTable.id],
  }),
}));
