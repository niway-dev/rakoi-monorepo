import { text, timestamp, boolean, index, uniqueIndex } from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";
import { createTable } from "../utils/table-creator";
import { userTable } from "./auth";
import { expenseTable } from "./expense";
import { settlementTable } from "./settlement";

export const groupTable = createTable(
  "group",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    name: text("name").notNull(),
    description: text("description"),
    currencyCode: text("currency_code").notNull().default("PEN"),
    // Multi-currency (doc 03): display default for the picker + consolidated view
    // (D7, editable). Backfilled from currencyCode for existing groups.
    baseCurrency: text("base_currency").notNull().default("PEN"),
    createdById: text("created_by_id")
      .notNull()
      .references(() => userTable.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
    type: text("type").notNull().default("standard"),
    category: text("category").notNull().default("other"),
    pinnedAt: timestamp("pinned_at"),
    importantAt: timestamp("important_at"),
    archivedAt: timestamp("archived_at"),
    deletedAt: timestamp("deleted_at"),
  },
  (table) => [index("group_createdById_idx").on(table.createdById)],
);

export const groupMemberTable = createTable(
  "group_member",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    groupId: text("group_id")
      .notNull()
      .references(() => groupTable.id, { onDelete: "cascade" }),
    userId: text("user_id").references(() => userTable.id, {
      onDelete: "set null",
    }),
    displayName: text("display_name").notNull(),
    role: text("role").notNull().default("member"),
    nickname: text("nickname"),
    isOffline: boolean("is_offline").notNull().default(false),
    invitedBy: text("invited_by").references(() => userTable.id),
    claimedAt: timestamp("claimed_at"),
    joinedAt: timestamp("joined_at").defaultNow().notNull(),
    leftAt: timestamp("left_at"),
    pinnedAt: timestamp("pinned_at"),
  },
  (table) => [
    uniqueIndex("groupMember_groupId_userId_idx").on(table.groupId, table.userId),
    index("groupMember_groupId_idx").on(table.groupId),
    index("groupMember_userId_idx").on(table.userId),
  ],
);

export const groupRelations = relations(groupTable, ({ one, many }) => ({
  createdBy: one(userTable, {
    fields: [groupTable.createdById],
    references: [userTable.id],
  }),
  members: many(groupMemberTable),
  expenses: many(expenseTable),
  settlements: many(settlementTable),
}));

export const groupMemberRelations = relations(groupMemberTable, ({ one }) => ({
  group: one(groupTable, {
    fields: [groupMemberTable.groupId],
    references: [groupTable.id],
  }),
  user: one(userTable, {
    fields: [groupMemberTable.userId],
    references: [userTable.id],
  }),
}));
