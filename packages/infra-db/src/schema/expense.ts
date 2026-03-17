import { text, timestamp, integer, index, uniqueIndex } from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";
import { createTable } from "../utils/table-creator";
import { userTable } from "./auth";
import { groupTable, groupMemberTable } from "./group";

export const expenseTable = createTable(
  "expense",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    groupId: text("group_id")
      .notNull()
      .references(() => groupTable.id, { onDelete: "cascade" }),
    description: text("description").notNull(),
    amount: integer("amount").notNull(),
    currencyCode: text("currency_code").notNull().default("PEN"),
    imageUrl: text("image_url"),
    splitType: text("split_type").notNull().default("even"),
    createdById: text("created_by_id")
      .notNull()
      .references(() => userTable.id),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
    deletedAt: timestamp("deleted_at"),
  },
  (table) => [
    index("expense_groupId_idx").on(table.groupId),
    index("expense_createdById_idx").on(table.createdById),
    index("expense_createdAt_idx").on(table.createdAt),
  ],
);

export const expensePayerTable = createTable(
  "expense_payer",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    expenseId: text("expense_id")
      .notNull()
      .references(() => expenseTable.id, { onDelete: "cascade" }),
    memberId: text("member_id")
      .notNull()
      .references(() => groupMemberTable.id),
    amount: integer("amount").notNull(),
  },
  (table) => [
    index("expensePayer_expenseId_idx").on(table.expenseId),
    uniqueIndex("expensePayer_expenseId_memberId_idx").on(table.expenseId, table.memberId),
  ],
);

export const expenseSplitTable = createTable(
  "expense_split",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    expenseId: text("expense_id")
      .notNull()
      .references(() => expenseTable.id, { onDelete: "cascade" }),
    memberId: text("member_id")
      .notNull()
      .references(() => groupMemberTable.id),
    amount: integer("amount").notNull(),
    extraAmount: integer("extra_amount").notNull().default(0),
  },
  (table) => [
    index("expenseSplit_expenseId_idx").on(table.expenseId),
    uniqueIndex("expenseSplit_expenseId_memberId_idx").on(table.expenseId, table.memberId),
  ],
);

export const expenseRelations = relations(expenseTable, ({ one, many }) => ({
  group: one(groupTable, {
    fields: [expenseTable.groupId],
    references: [groupTable.id],
  }),
  createdBy: one(userTable, {
    fields: [expenseTable.createdById],
    references: [userTable.id],
  }),
  payers: many(expensePayerTable),
  splits: many(expenseSplitTable),
}));

export const expensePayerRelations = relations(expensePayerTable, ({ one }) => ({
  expense: one(expenseTable, {
    fields: [expensePayerTable.expenseId],
    references: [expenseTable.id],
  }),
  member: one(groupMemberTable, {
    fields: [expensePayerTable.memberId],
    references: [groupMemberTable.id],
  }),
}));

export const expenseSplitRelations = relations(expenseSplitTable, ({ one }) => ({
  expense: one(expenseTable, {
    fields: [expenseSplitTable.expenseId],
    references: [expenseTable.id],
  }),
  member: one(groupMemberTable, {
    fields: [expenseSplitTable.memberId],
    references: [groupMemberTable.id],
  }),
}));
