import { text, timestamp, index, uniqueIndex } from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";
import { createTable } from "../utils/table-creator";
import { userTable } from "./auth";

export const friendshipTable = createTable(
  "friendship",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    requesterId: text("requester_id")
      .notNull()
      .references(() => userTable.id, { onDelete: "cascade" }),
    addresseeId: text("addressee_id")
      .notNull()
      .references(() => userTable.id, { onDelete: "cascade" }),
    status: text("status").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    uniqueIndex("friendship_requester_addressee_idx").on(table.requesterId, table.addresseeId),
    index("friendship_requesterId_status_idx").on(table.requesterId, table.status),
    index("friendship_addresseeId_status_idx").on(table.addresseeId, table.status),
  ],
);

export const friendshipRelations = relations(friendshipTable, ({ one }) => ({
  requester: one(userTable, {
    fields: [friendshipTable.requesterId],
    references: [userTable.id],
    relationName: "friendshipRequester",
  }),
  addressee: one(userTable, {
    fields: [friendshipTable.addresseeId],
    references: [userTable.id],
    relationName: "friendshipAddressee",
  }),
}));
