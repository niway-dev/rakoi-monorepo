import { text, timestamp, index, uniqueIndex } from "drizzle-orm/pg-core";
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
    inviteCode: text("invite_code").notNull(),
    createdById: text("created_by_id")
      .notNull()
      .references(() => userTable.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    uniqueIndex("group_inviteCode_idx").on(table.inviteCode),
    index("group_createdById_idx").on(table.createdById),
  ],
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
    userId: text("user_id")
      .notNull()
      .references(() => userTable.id, { onDelete: "cascade" }),
    role: text("role").notNull().default("member"),
    nickname: text("nickname"),
    joinedAt: timestamp("joined_at").defaultNow().notNull(),
    leftAt: timestamp("left_at"),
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
