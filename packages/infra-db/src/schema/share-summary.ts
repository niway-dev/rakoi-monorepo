import { text, timestamp, integer, index, uniqueIndex } from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";
import { createTable } from "../utils/table-creator";
import { userTable } from "./auth";
import { groupTable } from "./group";

export const shareSummaryTable = createTable(
  "share_summary",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    groupId: text("group_id")
      .notNull()
      .references(() => groupTable.id, { onDelete: "cascade" }),
    createdBy: text("created_by")
      .notNull()
      .references(() => userTable.id),
    slug: text("slug").notNull(),
    snapshot: text("snapshot").notNull(),
    viewCount: integer("view_count").notNull().default(0),
    expiresAt: timestamp("expires_at"),
    deactivatedAt: timestamp("deactivated_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("shareSummary_slug_idx").on(table.slug),
    index("shareSummary_groupId_idx").on(table.groupId),
  ],
);

export const shareSummaryRelations = relations(shareSummaryTable, ({ one }) => ({
  group: one(groupTable, {
    fields: [shareSummaryTable.groupId],
    references: [groupTable.id],
  }),
  creator: one(userTable, {
    fields: [shareSummaryTable.createdBy],
    references: [userTable.id],
  }),
}));
