import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import {
  GroupRepository,
  GroupMemberRepository,
  BalanceRepository,
  ShareSummaryRepository,
} from "@rakoi/infra-db/repositories";
import { generateInviteCode } from "@rakoi/domain/constants";
import { withErrorHandling } from "@/lib/server/with-error-handling";
import { Errors } from "@/lib/server/errors";
import { requireAuth } from "@/lib/auth/require-auth";
import { env } from "@/env/server";

function generateSlug(groupName: string): string {
  const base = groupName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 30);
  return `${base}-${generateInviteCode().toLowerCase()}`;
}

const inputSchema = z.object({ groupId: z.string().min(1, "Group ID is required") });

export const generateShareSummary = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => inputSchema.parse(input))
  .handler(
    withErrorHandling("generateShareSummary", async (ctx) => {
      const session = await requireAuth();

      const db = createDatabaseClient(env.DATABASE_URL);
      const memberRepo = new GroupMemberRepository(db);
      const groupRepo = new GroupRepository(db);
      const balanceRepo = new BalanceRepository(db);
      const shareSummaryRepo = new ShareSummaryRepository(db);

      const { groupId } = ctx.data;

      const membership = await memberRepo.verifyActiveMembership(groupId, session.user.id);
      if (!membership) throw Errors.forbidden("Not a member of this group");

      const group = await groupRepo.findById(groupId);
      if (!group) throw Errors.notFound("Group");

      const activeMembers = await memberRepo.getActiveMembers(groupId);
      const memberIds = activeMembers.map((m) => m.memberId);
      const balances = await balanceRepo.getAllMemberBalances(groupId, memberIds);

      const memberSnapshots = activeMembers.map((m) => {
        const bal = balances[m.memberId]!;
        return {
          member_id: m.memberId,
          display_name: m.displayName,
          is_offline: m.isOffline,
          total_paid: bal.totalPaid,
          total_owed: bal.totalOwed,
          balance: bal.balance,
        };
      });

      const debtors: { memberId: string; amount: number }[] = [];
      const creditors: { memberId: string; amount: number }[] = [];
      for (const m of memberSnapshots) {
        if (m.balance < 0) debtors.push({ memberId: m.member_id, amount: Math.abs(m.balance) });
        else if (m.balance > 0) creditors.push({ memberId: m.member_id, amount: m.balance });
      }
      debtors.sort((a, b) => b.amount - a.amount);
      creditors.sort((a, b) => b.amount - a.amount);

      const settlements: {
        from_member_id: string;
        from_name: string;
        to_member_id: string;
        to_name: string;
        amount: number;
      }[] = [];
      const nameMap = Object.fromEntries(memberSnapshots.map((m) => [m.member_id, m.display_name]));
      let i = 0,
        j = 0;
      while (i < debtors.length && j < creditors.length) {
        const transfer = Math.min(debtors[i]!.amount, creditors[j]!.amount);
        if (transfer > 0) {
          settlements.push({
            from_member_id: debtors[i]!.memberId,
            from_name: nameMap[debtors[i]!.memberId] ?? "Unknown",
            to_member_id: creditors[j]!.memberId,
            to_name: nameMap[creditors[j]!.memberId] ?? "Unknown",
            amount: transfer,
          });
        }
        debtors[i]!.amount -= transfer;
        creditors[j]!.amount -= transfer;
        if (debtors[i]!.amount === 0) i++;
        if (creditors[j]!.amount === 0) j++;
      }

      const totalExpenses = memberSnapshots.reduce((sum, m) => sum + m.total_paid, 0);

      const snapshot = JSON.stringify({
        group_name: group.name,
        currency: group.currencyCode,
        total_expenses: totalExpenses,
        members: memberSnapshots,
        settlements,
        generated_at: new Date().toISOString(),
      });

      const existing = await shareSummaryRepo.findActiveByGroupId(groupId);
      if (existing) {
        await shareSummaryRepo.updateSnapshot(existing.id, snapshot);
        return { slug: existing.slug };
      }

      const slug = generateSlug(group.name);
      const summary = await shareSummaryRepo.create({
        groupId,
        createdBy: session.user.id,
        slug,
        snapshot,
      });

      return { slug: summary.slug };
    }),
  );
