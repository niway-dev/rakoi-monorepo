import { sql } from "drizzle-orm";
import { text, timestamp, index, uniqueIndex } from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";
import { createTable } from "../utils/table-creator";
import { userTable } from "./auth";
import { groupTable } from "./group";

export const joinRequestTable = createTable(
  "join_request",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    groupId: text("group_id")
      .notNull()
      .references(() => groupTable.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => userTable.id, { onDelete: "cascade" }),
    message: text("message"),
    status: text("status").notNull().default("pending"),
    resolvedBy: text("resolved_by").references(() => userTable.id),
    resolvedAt: timestamp("resolved_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("joinRequest_group_user_pending_idx")
      .on(table.groupId, table.userId)
      .where(sql`${table.status} = 'pending'`),
    index("joinRequest_groupId_idx").on(table.groupId),
    index("joinRequest_userId_idx").on(table.userId),
  ],
);

export const joinRequestRelations = relations(joinRequestTable, ({ one }) => ({
  group: one(groupTable, {
    fields: [joinRequestTable.groupId],
    references: [groupTable.id],
  }),
  user: one(userTable, {
    fields: [joinRequestTable.userId],
    references: [userTable.id],
  }),
  resolver: one(userTable, {
    fields: [joinRequestTable.resolvedBy],
    references: [userTable.id],
  }),
}));
