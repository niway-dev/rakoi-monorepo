import { eq, sql } from "drizzle-orm";
import { groupTable } from "../schema";
import type { DatabaseClient } from "../client";

function generateInviteCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 8; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

export class GroupRepository {
  constructor(private db: DatabaseClient) {}

  async findById(groupId: string) {
    const [group] = await this.db
      .select()
      .from(groupTable)
      .where(eq(groupTable.id, groupId))
      .limit(1);
    return group ?? null;
  }

  async findByInviteCode(inviteCode: string) {
    const [group] = await this.db
      .select()
      .from(groupTable)
      .where(eq(groupTable.inviteCode, inviteCode))
      .limit(1);
    return group ?? null;
  }

  async findByIds(groupIds: string[]) {
    if (groupIds.length === 0) return [];
    return this.db.select().from(groupTable).where(sql`${groupTable.id} IN ${groupIds}`);
  }

  async create(data: {
    name: string;
    description: string | null;
    currencyCode: string;
    createdById: string;
  }) {
    const [group] = await this.db
      .insert(groupTable)
      .values({
        name: data.name,
        description: data.description,
        currencyCode: data.currencyCode,
        inviteCode: generateInviteCode(),
        createdById: data.createdById,
      })
      .returning();
    return group!;
  }
}
