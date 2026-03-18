import { text, timestamp, boolean, integer, index, uniqueIndex } from "drizzle-orm/pg-core";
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
    createdById: text("created_by_id")
      .notNull()
      .references(() => userTable.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
    type: text("type").notNull().default("standard"),
    // @deprecated — remove after migration, moved to recurring_config table
    recurringAmount: integer("recurring_amount"),
    // @deprecated — remove after migration, moved to recurring_config table
    recurringFrequency: text("recurring_frequency"),
    // @deprecated — remove after migration, moved to recurring_config table
    recurringBillingDay: integer("recurring_billing_day"),
    // @deprecated — remove after migration, moved to recurring_config table
    recurringSplitMode: text("recurring_split_mode"),
    // @deprecated — remove after migration, moved to recurring_config table
    recurringCustomSplits: text("recurring_custom_splits"),
    // @deprecated — remove after migration, moved to recurring_config table
    recurringPayerId: text("recurring_payer_id"),
    // @deprecated — remove after migration, moved to recurring_config table
    recurringStartDate: timestamp("recurring_start_date"),
    // @deprecated — remove after migration, moved to recurring_config table
    recurringIsActive: boolean("recurring_is_active"),
    // Phase 3 forward-compat
    privacyMode: text("privacy_mode").notNull().default("open"),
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
    inviteToken: text("invite_token"),
    invitedBy: text("invited_by").references(() => userTable.id),
    claimedAt: timestamp("claimed_at"),
    joinedAt: timestamp("joined_at").defaultNow().notNull(),
    leftAt: timestamp("left_at"),
  },
  (table) => [
    uniqueIndex("groupMember_groupId_userId_idx").on(table.groupId, table.userId),
    uniqueIndex("groupMember_inviteToken_idx").on(table.inviteToken),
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
